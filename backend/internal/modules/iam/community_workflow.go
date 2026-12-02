package iam

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"mime"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/gin-gonic/gin"
)

func (s service) submitCommunity(c *gin.Context, a actor) {
	id := target(c)
	var input struct {
		Revision  int
		Confirmed bool
	}
	if id < 1 || c.ShouldBindJSON(&input) != nil || input.Revision < 1 || !input.Confirmed {
		c.Status(400)
		return
	}
	s.change(c, a, "community.proposal.submit", func(ctx context.Context, tx *sql.Tx) (int64, error) {
		revising, err := lockCommunityEditable(ctx, tx, a, id, input.Revision)
		if err != nil {
			return 0, err
		}
		var version, period sql.NullInt64
		var raw []byte
		err = tx.QueryRowContext(ctx, `SELECT d.grant_version_id,v.period_id,d.payload
 FROM community_proposals d LEFT JOIN grant_scheme_versions v ON v.institution_id=d.institution_id AND v.id=d.grant_version_id
 WHERE d.id=?`, id).Scan(&version, &period, &raw)
		if err != nil {
			return 0, err
		}
		if !version.Valid || !period.Valid {
			return 0, fmt.Errorf("%w: pilih skema hibah Pengabdian sebelum mengajukan usulan", invalidProposal)
		}
		grant, err := lockProgramGrant(ctx, tx, a.tenant, period.Int64, version.Int64, "community")
		if err != nil {
			return 0, err
		}
		if !revising && (!grant.open || !grant.current) {
			return 0, unavailableGrant
		}
		var validProgram bool
		var template string
		err = tx.QueryRowContext(ctx, `SELECT p.program='community' AND s.program='community' AND s.is_active,v.community_template`+
			communityGrantJoins+` WHERE v.institution_id=? AND v.id=?`, a.tenant, version.Int64).Scan(&validProgram, &template)
		if err != nil {
			return 0, err
		}
		if !validProgram {
			return 0, unavailableGrant
		}
		var data communityData
		if err := json.Unmarshal(raw, &data); err != nil {
			return 0, err
		}
		for _, field := range []struct{ label, value string }{
			{"Mitra", data.Partner}, {"Lokasi kegiatan", data.Location}, {"Pendahuluan", data.Introduction},
			{"Permasalahan prioritas", data.Need}, {"Solusi", data.Solution}, {"Metode", data.Plan}, {"Luaran", data.Outcome},
		} {
			if strings.TrimSpace(field.value) == "" {
				return 0, fmt.Errorf("%w: lengkapi %s sebelum mengajukan usulan", invalidProposal, field.label)
			}
		}
		if template == communitySisterSchool {
			if data.PartnerRepresentative == "" || data.PartnerIdentifier == "" {
				return 0, fmt.Errorf("%w: lengkapi nama dan identitas penandatangan sekolah mitra", invalidProposal)
			}
			if strings.TrimSpace(data.Technology) == "" {
				return 0, fmt.Errorf("%w: lengkapi gambaran IPTEKS untuk Sister School", invalidProposal)
			}
		}
		if len(data.Schedule) == 0 {
			return 0, fmt.Errorf("%w: tambahkan minimal satu kegiatan pada jadwal pelaksanaan", invalidProposal)
		}
		budget, _ := strconv.ParseUint(data.Budget, 10, 64)
		if budget > grant.budget {
			return 0, fmt.Errorf("%w: anggaran usulan melebihi batas anggaran skema", invalidProposal)
		}
		if grant.required || grant.requireNuptk || grant.minJafung != "" {
			var matches, active, withNUPTK int
			var jafung string
			if err := tx.QueryRowContext(ctx, `SELECT COUNT(*),COALESCE(SUM(is_active),0),
 COALESCE(SUM(is_active AND TRIM(nuptk) NOT IN ('','-')),0),COALESCE(MAX(CASE WHEN is_active THEN jafung ELSE '' END),'')
 FROM lecturers WHERE institution_id=? AND (user_id=? OR (user_id IS NULL AND email=?))`, a.tenant, a.ID, a.Email).
				Scan(&matches, &active, &withNUPTK, &jafung); err != nil {
				return 0, err
			}
			status, reasons := assessEligibility(true, true, grant.required, grant.requireNuptk, grant.minJafung, grant.manual, matches, active, withNUPTK, jafung, 0, 0)
			if status == "ineligible" {
				return 0, fmt.Errorf("%w: %s", eligibilityBlocked, strings.Join(reasons, " "))
			}
		}
		if err := validateTeamRefs(ctx, tx, a.tenant, proposalData{Team: data.Members, Students: data.Students}); err != nil {
			return 0, err
		}
		var count int
		err = tx.QueryRowContext(ctx, `SELECT COUNT(*) FROM community_proposals d
 JOIN grant_scheme_versions v ON v.institution_id=d.institution_id AND v.id=d.grant_version_id
 WHERE d.institution_id=? AND v.period_id=? AND v.scheme_id=? AND d.submitted_at IS NOT NULL AND d.is_active AND d.id<>?`, a.tenant, period.Int64, grant.scheme, id).Scan(&count)
		if err != nil {
			return 0, err
		}
		if !revising && count >= grant.quota {
			return 0, quotaFull
		}
		_, err = tx.ExecContext(ctx, `UPDATE community_proposals SET funding_required_for_reporting=IF(submitted_at IS NULL,TRUE,funding_required_for_reporting),
 submitted_at=COALESCE(submitted_at,UTC_TIMESTAMP(6)),selection_status='submitted',selection_note='',revision=revision+1 WHERE id=?`, id)
		return id, err
	})
}

type communityReportQuery interface {
	QueryRowContext(context.Context, string, ...any) *sql.Row
}

func communityReportingAccess(ctx context.Context, db communityReportQuery, a actor, id int64, lock bool) (journal, final bool, err error) {
	query := `SELECT p.allow_daily_journal AND (NOT d.funding_required_for_reporting OR d.funding_decision='funded'),
 p.allow_final_report AND (NOT d.funding_required_for_reporting OR d.funding_decision='funded')
 FROM community_proposals d JOIN grant_scheme_versions v ON v.institution_id=d.institution_id AND v.id=d.grant_version_id
 JOIN grant_periods p ON p.institution_id=v.institution_id AND p.id=v.period_id
 WHERE d.institution_id=? AND d.owner_user_id=? AND d.id=? AND d.is_active AND d.submitted_at IS NOT NULL`
	if lock {
		query += " FOR UPDATE"
	}
	err = db.QueryRowContext(ctx, query, a.tenant, a.ID, id).Scan(&journal, &final)
	return
}

func communityReadError(c *gin.Context, err error) {
	if errors.Is(err, sql.ErrNoRows) {
		c.Status(404)
	} else {
		c.Status(503)
	}
}

type communityEvidence struct {
	Name string `json:"name"`
	MIME string `json:"mime"`
}

type communityJournalEntry struct {
	journalEntry
	Evidence []communityEvidence `json:"evidence"`
}

func (s service) listCommunityJournal(c *gin.Context, a actor) {
	ctx := c.Request.Context()
	id := target(c)
	if _, _, err := communityReportingAccess(ctx, s.db, a, id, false); err != nil {
		communityReadError(c, err)
		return
	}
	rows, err := s.db.QueryContext(ctx, `SELECT j.id,DATE_FORMAT(j.entry_date,'%Y-%m-%d'),j.activity,j.result,j.obstacle,j.revision,
 j.progress,j.file_number,j.cost_category,CAST(j.amount_idr AS CHAR),e.filename,e.mime
 FROM community_journal j LEFT JOIN community_journal_evidence e ON e.journal_id=j.id
 WHERE j.proposal_id=? ORDER BY j.entry_date DESC,j.id DESC,e.id`, id)
	if err != nil {
		c.Status(503)
		return
	}
	defer rows.Close()
	items := []communityJournalEntry{}
	for rows.Next() {
		var item communityJournalEntry
		var filename, media sql.NullString
		if err := rows.Scan(&item.ID, &item.Date, &item.Activity, &item.Result, &item.Obstacle, &item.Revision,
			&item.Progress, &item.FileNumber, &item.Category, &item.Amount, &filename, &media); err != nil {
			c.Status(503)
			return
		}
		if len(items) == 0 || items[len(items)-1].ID != item.ID {
			item.Evidence = []communityEvidence{}
			items = append(items, item)
		}
		if filename.Valid {
			entry := &items[len(items)-1]
			entry.Evidence = append(entry.Evidence, communityEvidence{Name: filename.String, MIME: media.String})
			entry.EvidenceCount++
		}
	}
	if rows.Err() != nil {
		c.Status(503)
		return
	}
	c.JSON(200, items)
}

func (s service) downloadCommunityJournalEvidence(c *gin.Context, a actor) {
	entryID, entryErr := strconv.ParseInt(c.Param("entry"), 10, 64)
	position, posErr := strconv.Atoi(c.Param("position"))
	if target(c) < 1 || entryErr != nil || entryID < 1 || posErr != nil || position < 1 || position > 3 {
		c.Status(400)
		return
	}
	var name, media string
	var body []byte
	err := s.db.QueryRowContext(c.Request.Context(), `SELECT e.filename,e.mime,e.content FROM community_journal_evidence e
 JOIN community_journal j ON j.id=e.journal_id JOIN community_proposals p ON p.id=j.proposal_id
 WHERE p.institution_id=? AND p.owner_user_id=? AND p.id=? AND p.is_active AND p.submitted_at IS NOT NULL AND j.id=?
 ORDER BY e.id LIMIT 1 OFFSET ?`, a.tenant, a.ID, target(c), entryID, position-1).Scan(&name, &media, &body)
	if err != nil {
		communityReadError(c, err)
		return
	}
	c.Header("Content-Disposition", mime.FormatMediaType("attachment", map[string]string{"filename": name}))
	c.Header("X-Content-Type-Options", "nosniff")
	c.Header("Cache-Control", "private, no-store")
	c.Data(200, media, body)
}

func (s service) changeCommunityJournal(c *gin.Context, a actor) {
	id := target(c)
	entryID, _ := strconv.ParseInt(c.Param("entry"), 10, 64)
	creating, deleting := c.Request.Method == http.MethodPost, c.Request.Method == http.MethodDelete
	var item struct {
		journalEntry
		Files []journalEvidenceUpload `json:"files"`
	}
	var amount uint64
	if id < 1 || c.ShouldBindJSON(&item) != nil || (!creating && (entryID < 1 || item.Revision < 1)) {
		c.Status(400)
		return
	}
	if !deleting {
		item.Activity = strings.TrimSpace(item.Activity)
		item.Category = strings.TrimSpace(item.Category)
		item.FileNumber = strings.TrimSpace(item.FileNumber)
		if item.Amount != "" {
			var err error
			amount, err = strconv.ParseUint(item.Amount, 10, 64)
			if err != nil || len(item.Amount) > 15 || strings.Trim(item.Amount, "0123456789") != "" {
				c.JSON(400, gin.H{"message": "Nominal harus berupa rupiah bulat."})
				return
			}
		}
		if (item.Progress != nil && (*item.Progress < 0 || *item.Progress > 100)) ||
			utf8.RuneCountInString(item.FileNumber) > 100 || utf8.RuneCountInString(item.Category) > 200 ||
			(amount > 0 && item.Category == "") || len(item.Files) > 3 {
			c.JSON(400, gin.H{"message": "Periksa kelompok biaya, nomor berkas, capaian 0–100%, dan maksimal tiga bukti."})
			return
		}
		for i := range item.Files {
			if !item.Files[i].validate() {
				c.JSON(400, gin.H{"message": "Bukti harus berupa PDF, JPG, atau PNG, maksimal 2 MB per berkas."})
				return
			}
		}
		date, dateErr := time.Parse(time.DateOnly, item.Date)
		if dateErr != nil || date.Year() < 1000 || item.Activity == "" || utf8.RuneCountInString(item.Activity) > 3000 ||
			utf8.RuneCountInString(item.Result) > 3000 || utf8.RuneCountInString(item.Obstacle) > 3000 {
			c.JSON(400, gin.H{"message": "Isi tanggal dan kegiatan. Setiap uraian maksimal 3.000 karakter."})
			return
		}
	}
	s.change(c, a, "community.journal."+strings.ToLower(c.Request.Method), func(ctx context.Context, tx *sql.Tx) (int64, error) {
		allow, _, err := communityReportingAccess(ctx, tx, a, id, true)
		if err != nil {
			return 0, err
		}
		if !allow {
			return 0, fmt.Errorf("%w: catatan harian belum diaktifkan untuk periode ini", invalidProposal)
		}
		if deleting {
			result, err := tx.ExecContext(ctx, "DELETE FROM community_journal WHERE id=? AND proposal_id=? AND revision=?", entryID, id, item.Revision)
			return communityUpdated(result, err, entryID)
		}
		if creating {
			result, err := tx.ExecContext(ctx, `INSERT INTO community_journal
 (proposal_id,entry_date,activity,result,obstacle,progress,file_number,cost_category,amount_idr) VALUES (?,?,?,?,?,?,?,?,?)`,
				id, item.Date, item.Activity, item.Result, item.Obstacle, item.Progress, item.FileNumber, item.Category, amount)
			if err != nil {
				return 0, err
			}
			entryID, err = result.LastInsertId()
			if err != nil {
				return 0, err
			}
		} else {
			result, err := tx.ExecContext(ctx, `UPDATE community_journal SET entry_date=?,activity=?,result=?,obstacle=?,
 progress=?,file_number=?,cost_category=?,amount_idr=?,revision=revision+1 WHERE id=? AND proposal_id=? AND revision=?`,
				item.Date, item.Activity, item.Result, item.Obstacle, item.Progress, item.FileNumber, item.Category, amount, entryID, id, item.Revision)
			if _, err := communityUpdated(result, err, entryID); err != nil {
				return 0, err
			}
		}
		if len(item.Files) > 0 {
			var existing int
			if err := tx.QueryRowContext(ctx, "SELECT COUNT(*) FROM community_journal_evidence WHERE journal_id=?", entryID).Scan(&existing); err != nil {
				return 0, err
			}
			if existing+len(item.Files) > 3 {
				return 0, fmt.Errorf("%w: maksimal tiga berkas per catatan", invalidProposal)
			}
			for _, file := range item.Files {
				if _, err := tx.ExecContext(ctx, "INSERT INTO community_journal_evidence (journal_id,filename,mime,content) VALUES (?,?,?,?)",
					entryID, file.Name, file.media, file.Content); err != nil {
					return 0, err
				}
			}
		}
		return entryID, nil
	})
}

func communityUpdated(result sql.Result, err error, id int64) (int64, error) {
	if err != nil {
		return 0, err
	}
	count, err := result.RowsAffected()
	if err == nil && count != 1 {
		err = staleProposal
	}
	return id, err
}

type communityFinalData struct {
	Schedule     *[]communitySchedule `json:"schedule,omitempty"`
	Introduction *string              `json:"introduction,omitempty"`
	Priorities   *string              `json:"priorities,omitempty"`
	Solution     *string              `json:"solution,omitempty"`
	Technology   *string              `json:"technology,omitempty"`
	Execution    string               `json:"execution"`
	Results      string               `json:"results"`
	Conclusion   string               `json:"conclusion"`
	Outputs      string               `json:"outputs"`
	References   string               `json:"references"`
	Summary      string               `json:"summary"`
	Budget       string               `json:"budget"`
	Map          *string              `json:"map,omitempty"`
	Poster       string               `json:"poster"`
	Permit       string               `json:"permit"`
	Photos       string               `json:"photos"`
	Satisfaction string               `json:"satisfaction"`
}

type communityFinalInput struct {
	Revision int                `json:"revision"`
	Data     communityFinalData `json:"data"`
}

func (s service) getCommunityFinal(c *gin.Context, a actor) {
	ctx := c.Request.Context()
	id := target(c)
	if _, _, err := communityReportingAccess(ctx, s.db, a, id, false); err != nil {
		communityReadError(c, err)
		return
	}
	var item communityFinalInput
	var raw []byte
	err := s.db.QueryRowContext(ctx, "SELECT revision,payload FROM community_final_reports WHERE proposal_id=?", id).Scan(&item.Revision, &raw)
	switch {
	case errors.Is(err, sql.ErrNoRows):
	case err != nil || json.Unmarshal(raw, &item.Data) != nil:
		c.Status(503)
		return
	}
	c.JSON(200, item)
}

func (s service) saveCommunityFinal(c *gin.Context, a actor) {
	id := target(c)
	var input communityFinalInput
	if id < 1 || c.ShouldBindJSON(&input) != nil || input.Revision < 0 {
		c.Status(400)
		return
	}
	data := input.Data
	for _, value := range []string{data.Summary, data.Execution, data.Results, data.Outputs, data.Budget, data.Conclusion, data.References} {
		if utf8.RuneCountInString(value) > 16000 {
			c.JSON(400, gin.H{"message": "Setiap bagian laporan maksimal 16.000 karakter."})
			return
		}
	}
	for _, value := range []*string{data.Introduction, data.Priorities, data.Solution, data.Technology} {
		if value != nil && utf8.RuneCountInString(*value) > 16000 {
			c.JSON(400, gin.H{"message": "Setiap bagian laporan maksimal 16.000 karakter."})
			return
		}
	}
	links := []*string{data.Map, &data.Poster, &data.Permit, &data.Photos, &data.Satisfaction}
	for _, value := range links {
		if value == nil {
			continue
		}
		*value = strings.TrimSpace(*value)
		if *value == "" {
			continue
		}
		link, err := url.Parse(*value)
		if err != nil || len(*value) > 2048 || link.Hostname() == "" || link.User != nil || (link.Scheme != "https" && link.Scheme != "http") {
			c.JSON(400, gin.H{"message": "Gunakan tautan lampiran HTTP atau HTTPS yang valid (maksimal 2.048 karakter)."})
			return
		}
	}

	raw, err := json.Marshal(data)
	if err != nil {
		c.Status(503)
		return
	}
	s.change(c, a, "community.final.save", func(ctx context.Context, tx *sql.Tx) (int64, error) {
		_, allow, err := communityReportingAccess(ctx, tx, a, id, true)
		if err != nil {
			return 0, err
		}
		if !allow {
			return 0, fmt.Errorf("%w: laporan akhir belum diaktifkan untuk periode ini", invalidProposal)
		}
		var template string
		if err := tx.QueryRowContext(ctx, `SELECT v.community_template FROM community_proposals d
 JOIN grant_scheme_versions v ON v.institution_id=d.institution_id AND v.id=d.grant_version_id
 WHERE d.institution_id=? AND d.id=?`, a.tenant, id).Scan(&template); err != nil {
			return 0, err
		}
		if template == communitySisterSchool {
			if data.Schedule != nil {
				if err := validateCommunitySchedule(*data.Schedule, 8, "bulan"); err != nil {
					return 0, err
				}
			}
			for _, section := range []struct {
				label, value string
				limit        int
			}{
				{"Pendahuluan", finalNarrative(data.Introduction), 1000},
				{"Permasalahan prioritas", finalNarrative(data.Priorities), 500},
				{"Solusi", finalNarrative(data.Solution), 1500},
				{"Metode", data.Execution, 1500},
				{"Gambaran IPTEKS", finalNarrative(data.Technology), 500},
				{"Kesimpulan", data.Conclusion, 500},
			} {
				if len(strings.Fields(section.value)) > section.limit {
					return 0, fmt.Errorf("%w: %s maksimal %d kata", invalidProposal, section.label, section.limit)
				}
			}
		}

		var current int
		err = tx.QueryRowContext(ctx, "SELECT revision FROM community_final_reports WHERE proposal_id=?", id).Scan(&current)
		if errors.Is(err, sql.ErrNoRows) && input.Revision == 0 {
			_, err = tx.ExecContext(ctx, "INSERT INTO community_final_reports (proposal_id,payload) VALUES (?,?)", id, string(raw))
			return id, err
		}
		if errors.Is(err, sql.ErrNoRows) || err == nil && (current != input.Revision || current < 1) {
			return 0, staleProposal
		}
		if err != nil {
			return 0, err
		}
		result, err := tx.ExecContext(ctx, "UPDATE community_final_reports SET payload=?,revision=revision+1 WHERE proposal_id=? AND revision=?", string(raw), id, current)
		return communityUpdated(result, err, id)
	})
}

func finalNarrative(value *string) string {
	if value == nil {
		return ""
	}
	return *value
}
