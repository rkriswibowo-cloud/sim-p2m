package iam

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/gin-gonic/gin"
)

const communityDraft = "community.draft"

type communityData struct {
	PartnerStatement      *communityPartnerStatement `json:"partnerStatement,omitempty"`
	ChairExpertise        string                     `json:"chairExpertise,omitempty"`
	ChairHours            int                        `json:"chairHours,omitempty"`
	PartnerRepresentative string                     `json:"partnerRepresentative,omitempty"`
	PartnerIdentifier     string                     `json:"partnerIdentifier,omitempty"`
	Partner               string                     `json:"partner"`
	Location              string                     `json:"location"`
	Need                  string                     `json:"need"`
	Plan                  string                     `json:"plan"`
	Outcome               string                     `json:"outcome"`
	Budget                string                     `json:"budget"`
	Audience              string                     `json:"audience"`
	Indicator             string                     `json:"indicator"`
	StartsOn              string                     `json:"startsOn"`
	EndsOn                string                     `json:"endsOn"`
	Introduction          string                     `json:"introduction"`
	Solution              string                     `json:"solution"`
	Technology            string                     `json:"technology"`
	References            string                     `json:"references"`
	Schedule              []communitySchedule        `json:"schedule"`
	Costs                 []communityCost            `json:"costs"`
	Targets               []communityTarget          `json:"targets"`
	Team                  string                     `json:"team"`
	Members               []memberInput              `json:"members"`
	Students              []studentInput             `json:"students"`
	LocationMap           string                     `json:"locationMap"`
}

type communityChairDetails struct {
	ID      int64  `json:"id"`
	Name    string `json:"name"`
	Code    string `json:"code"`
	Nuptk   string `json:"nuptk"`
	Program string `json:"program"`
	Faculty string `json:"faculty"`
	Phone   string `json:"phone"`
	Email   string `json:"email"`

	studyProgramID int64
	facultyID      int64
}

func communityChair(ctx context.Context, db interface {
	QueryRowContext(context.Context, string, ...any) *sql.Row
}, a actor) (communityChairDetails, error) {
	chair := communityChairDetails{Name: a.Name, Email: a.Email}
	err := db.QueryRowContext(ctx, `SELECT l.id,l.name,l.code,COALESCE(l.nuptk,''),COALESCE(sp.name,''),COALESCE(f.name,''),
 COALESCE(l.phone,''),COALESCE(NULLIF(l.email,''),?),COALESCE(sp.id,0),COALESCE(f.id,0)
 FROM lecturers l
 LEFT JOIN study_programs sp ON sp.institution_id=l.institution_id AND sp.id=l.parent_id
 LEFT JOIN faculties f ON f.institution_id=sp.institution_id AND f.id=sp.parent_id
 WHERE l.institution_id=? AND l.is_active AND (l.user_id=? OR (l.user_id IS NULL AND l.email=?))
 ORDER BY (l.user_id IS NOT NULL) DESC,l.id LIMIT 1`, a.Email, a.tenant, a.ID, a.Email).
		Scan(&chair.ID, &chair.Name, &chair.Code, &chair.Nuptk, &chair.Program, &chair.Faculty, &chair.Phone, &chair.Email, &chair.studyProgramID, &chair.facultyID)
	if errors.Is(err, sql.ErrNoRows) {
		return chair, nil
	}
	return chair, err
}

func (s service) communityTeamOptions(c *gin.Context, a actor) {
	ctx := c.Request.Context()
	chair, err := communityChair(ctx, s.db, a)
	if err != nil {
		c.Status(503)
		return
	}
	lecturers, err := communityLecturerOptions(ctx, s.db, a.tenant)
	if err != nil {
		c.Status(503)
		return
	}
	officials := loadProposalOfficials(ctx, s.db, a.tenant, chair.studyProgramID, chair.facultyID)
	rows, err := s.db.QueryContext(ctx, `SELECT s.id,s.name,p.name FROM students s
 JOIN study_programs p ON p.institution_id=s.institution_id AND p.id=s.parent_id
 WHERE s.institution_id=? AND s.is_active ORDER BY s.name,s.id`, a.tenant)
	if err != nil {
		c.Status(503)
		return
	}
	defer rows.Close()
	type studentChoice struct {
		ID      int64  `json:"id"`
		Name    string `json:"name"`
		Program string `json:"program"`
	}
	students := []studentChoice{}
	for rows.Next() {
		var student studentChoice
		if err := rows.Scan(&student.ID, &student.Name, &student.Program); err != nil {
			c.Status(503)
			return
		}
		students = append(students, student)
	}
	if rows.Err() != nil {
		c.Status(503)
		return
	}
	c.JSON(200, gin.H{"chair": chair, "lecturers": lecturers, "students": students, "officials": officials})
}

func communityLecturerOptions(ctx context.Context, db *sql.DB, tenant int64) ([]lecturerDetail, error) {
	rows, err := db.QueryContext(ctx, `SELECT l.id,l.name,l.code,COALESCE(l.nuptk,''),COALESCE(sp.name,''),COALESCE(l.phone,''),COALESCE(l.email,'')
 FROM lecturers l LEFT JOIN study_programs sp ON sp.institution_id=l.institution_id AND sp.id=l.parent_id
 WHERE l.institution_id=? AND l.is_active ORDER BY l.name,l.id`, tenant)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	lecturers := []lecturerDetail{}
	for rows.Next() {
		var detail lecturerDetail
		if err := rows.Scan(&detail.ID, &detail.Name, &detail.Code, &detail.NUPTK, &detail.StudyProgram, &detail.Phone, &detail.Email); err != nil {
			return nil, err
		}
		lecturers = append(lecturers, detail)
	}
	return lecturers, rows.Err()
}

type communityCost struct {
	Category string `json:"category"`
	Item     string `json:"item"`
	Reason   string `json:"reason"`
	Quantity int    `json:"quantity"`
	Price    string `json:"price"`
}

type communityTarget struct {
	Solution  string `json:"solution"`
	Output    string `json:"output"`
	Indicator string `json:"indicator"`
}

func communityBudget(costs []communityCost) (string, error) {
	var total uint64
	for i, row := range costs {
		price, err := strconv.ParseUint(row.Price, 10, 64)
		category := row.Category == "materials" || row.Category == "copies" || row.Category == "support" || row.Category == "other"
		if err != nil || price == 0 || price > 999999999999999 || !category || row.Quantity < 1 || row.Quantity > 100000 ||
			strings.TrimSpace(row.Item) == "" || strings.TrimSpace(row.Reason) == "" || utf8.RuneCountInString(row.Item) > 300 ||
			utf8.RuneCountInString(row.Reason) > 500 || honorPattern.MatchString(row.Item) || honorPattern.MatchString(row.Reason) ||
			price > (999999999999999-total)/uint64(row.Quantity) {
			return "", fmt.Errorf("Periksa kelompok, kebutuhan, justifikasi, jumlah, dan harga pada baris RAB %d. Honor pelaksana tidak diperbolehkan.", i+1)
		}
		total += price * uint64(row.Quantity)
	}
	return strconv.FormatUint(total, 10), nil
}

type communitySchedule struct {
	Activity string `json:"activity"`
	From     int    `json:"from"`
	To       int    `json:"to"`
}

const selectableCommunityGrant = ` p.program='community' AND s.program='community' AND s.is_active
 AND p.opens_at<=UTC_TIMESTAMP() AND p.closes_at>UTC_TIMESTAMP()
 AND v.version_no=(SELECT MAX(x.version_no) FROM grant_scheme_versions x
 WHERE x.institution_id=v.institution_id AND x.period_id=v.period_id AND x.scheme_id=v.scheme_id)`

const communityGrantJoins = ` FROM grant_scheme_versions v
 JOIN grant_periods p ON p.institution_id=v.institution_id AND p.id=v.period_id
 JOIN schemes s ON s.institution_id=v.institution_id AND s.id=v.scheme_id`

func (s service) communityGrantOptions(c *gin.Context, a actor) {
	rows, err := s.db.QueryContext(c.Request.Context(), `SELECT v.id,v.scheme_name,p.name,p.proposal_year,CAST(v.budget_idr AS CHAR),v.community_template`+
		communityGrantJoins+` WHERE v.institution_id=? AND`+selectableCommunityGrant+
		` ORDER BY p.proposal_year DESC,p.opens_at DESC,v.scheme_name,v.id DESC`, a.tenant)
	if err != nil {
		c.Status(503)
		return
	}
	defer rows.Close()
	type option struct {
		CommunityTemplate string `json:"communityTemplate"`
		ID                int64  `json:"id"`
		Scheme            string `json:"scheme"`
		Period            string `json:"period"`
		Year              int    `json:"year"`
		Budget            string `json:"budget"`
	}
	items := []option{}
	for rows.Next() {
		var item option
		if err := rows.Scan(&item.ID, &item.Scheme, &item.Period, &item.Year, &item.Budget, &item.CommunityTemplate); err != nil {
			c.Status(503)
			return
		}
		items = append(items, item)
	}
	if rows.Err() != nil {
		c.Status(503)
		return
	}
	c.JSON(200, items)
}

func (s service) listCommunity(c *gin.Context, a actor) {
	rows, err := s.db.QueryContext(c.Request.Context(), `SELECT d.id,d.title,d.payload,d.revision,d.updated_at,d.grant_version_id,
 COALESCE(v.scheme_name,''),COALESCE(p.name,''),COALESCE(CAST(v.budget_idr AS CHAR),''),COALESCE(p.proposal_year,0),d.submitted_at,
 COALESCE(p.allow_daily_journal,FALSE) AND (NOT d.funding_required_for_reporting OR d.funding_decision='funded'),
 COALESCE(p.allow_final_report,FALSE) AND (NOT d.funding_required_for_reporting OR d.funding_decision='funded'),COALESCE(v.community_template,'general'),
 d.selection_status,d.selection_note,d.funding_decision,CAST(d.approved_budget_idr AS CHAR),d.funding_required_for_reporting,
 COALESCE((SELECT f.note FROM funding_recommendations f WHERE f.institution_id=d.institution_id AND f.program='community' AND f.proposal_id=d.id AND f.state='approved' ORDER BY f.id DESC LIMIT 1),'')
 FROM community_proposals d LEFT JOIN grant_scheme_versions v ON v.institution_id=d.institution_id AND v.id=d.grant_version_id
 LEFT JOIN grant_periods p ON p.institution_id=v.institution_id AND p.id=v.period_id
 WHERE d.institution_id=? AND d.owner_user_id=? AND d.is_active ORDER BY d.updated_at DESC,d.id DESC`, a.tenant, a.ID)
	if err != nil {
		c.Status(503)
		return
	}
	defer rows.Close()
	type draft struct {
		SelectionStatus   string        `json:"selectionStatus"`
		SelectionNote     string        `json:"selectionNote"`
		FundingDecision   string        `json:"fundingDecision"`
		ApprovedBudget    *string       `json:"approvedBudget"`
		FundingRequired   bool          `json:"fundingRequired"`
		FundingNote       string        `json:"fundingNote"`
		CommunityTemplate string        `json:"communityTemplate"`
		ID                int64         `json:"id"`
		Title             string        `json:"title"`
		Data              communityData `json:"data"`
		Revision          int           `json:"revision"`
		UpdatedAt         time.Time     `json:"updatedAt"`
		GrantVersionID    *int64        `json:"grantVersionId"`
		Scheme            string        `json:"scheme"`
		Period            string        `json:"period"`
		GrantBudget       string        `json:"grantBudget"`
		ProposalYear      int           `json:"proposalYear"`
		SubmittedAt       *time.Time    `json:"submittedAt"`
		AllowJournal      bool          `json:"allowJournal"`
		AllowFinal        bool          `json:"allowFinal"`
	}
	items := []draft{}
	for rows.Next() {
		var item draft
		var raw []byte
		if rows.Scan(&item.ID, &item.Title, &raw, &item.Revision, &item.UpdatedAt, &item.GrantVersionID, &item.Scheme, &item.Period, &item.GrantBudget, &item.ProposalYear, &item.SubmittedAt, &item.AllowJournal, &item.AllowFinal, &item.CommunityTemplate, &item.SelectionStatus, &item.SelectionNote, &item.FundingDecision, &item.ApprovedBudget, &item.FundingRequired, &item.FundingNote) != nil || json.Unmarshal(raw, &item.Data) != nil {
			c.Status(503)
			return
		}
		items = append(items, item)
	}
	if rows.Err() != nil {
		c.Status(503)
		return
	}
	c.JSON(200, items)
}

func (s service) saveCommunity(c *gin.Context, a actor) {
	var input struct {
		Title          string        `json:"title"`
		Data           communityData `json:"data"`
		Revision       int           `json:"revision"`
		GrantVersionID *int64        `json:"grantVersionId"`
	}
	id := target(c)
	creating := c.Request.Method == "POST"
	if c.ShouldBindJSON(&input) != nil || (!creating && (id < 1 || input.Revision < 1)) {
		c.Status(400)
		return
	}
	input.Title = strings.TrimSpace(input.Title)
	data := &input.Data
	data.Budget = strings.TrimSpace(data.Budget)
	data.PartnerRepresentative = strings.TrimSpace(data.PartnerRepresentative)
	data.PartnerIdentifier = strings.TrimSpace(data.PartnerIdentifier)
	if len(data.Members) > 3 || len(data.Students) > 50 {
		c.JSON(400, gin.H{"message": "Pilih maksimal 3 anggota dosen dan 50 mahasiswa."})
		return
	}
	if len(data.Costs) > 40 || len(data.Targets) > 30 || utf8.RuneCountInString(data.Team) > 3000 || utf8.RuneCountInString(data.LocationMap) > 2048 {
		c.JSON(400, gin.H{"message": "Periksa panjang identitas tim, tautan peta, jumlah rincian RAB, dan target luaran."})
		return
	}
	if data.Costs != nil {
		total, err := communityBudget(data.Costs)
		if err != nil {
			c.JSON(400, gin.H{"message": err.Error()})
			return
		}
		data.Budget = total
	}
	for i, row := range data.Targets {
		if strings.TrimSpace(row.Solution) == "" || strings.TrimSpace(row.Output) == "" || strings.TrimSpace(row.Indicator) == "" ||
			utf8.RuneCountInString(row.Solution) > 300 || utf8.RuneCountInString(row.Output) > 300 || utf8.RuneCountInString(row.Indicator) > 300 {
			c.JSON(400, gin.H{"message": fmt.Sprintf("Lengkapi solusi, luaran, dan indikator pada baris target %d.", i+1)})
			return
		}
	}
	for _, section := range []struct {
		label, value string
		limit        int
	}{
		{"Pendahuluan", data.Introduction, 1000}, {"Permasalahan prioritas", data.Need, 500},
		{"Solusi", data.Solution, 1500}, {"Metode", data.Plan, 1500}, {"Gambaran IPTEKS", data.Technology, 500},
	} {
		if utf8.RuneCountInString(section.value) > 12000 || len(strings.Fields(section.value)) > section.limit {
			c.JSON(400, gin.H{"message": fmt.Sprintf("%s maksimal %d kata dan 12.000 karakter.", section.label, section.limit)})
			return
		}
	}
	if len(data.Schedule) > 30 || utf8.RuneCountInString(data.References) > 12000 {
		c.JSON(400, gin.H{"message": "Jadwal maksimal 30 kegiatan dan daftar pustaka maksimal 12.000 karakter."})
		return
	}
	for _, date := range []string{data.StartsOn, data.EndsOn} {
		if date != "" {
			if _, err := time.Parse(time.DateOnly, date); err != nil {
				c.JSON(400, gin.H{"message": "Gunakan tanggal pelaksanaan yang valid."})
				return
			}
		}
	}
	if data.StartsOn != "" && data.EndsOn != "" && data.EndsOn < data.StartsOn {
		c.JSON(400, gin.H{"message": "Tanggal selesai harus sama dengan atau setelah tanggal mulai."})
		return
	}
	if input.Title == "" || utf8.RuneCountInString(input.Title) > 300 ||
		utf8.RuneCountInString(data.Partner) > 200 || utf8.RuneCountInString(data.PartnerRepresentative) > 200 || utf8.RuneCountInString(data.PartnerIdentifier) > 64 || utf8.RuneCountInString(data.Location) > 300 || utf8.RuneCountInString(data.ChairExpertise) > 200 || data.ChairHours < 0 || data.ChairHours > 168 ||
		utf8.RuneCountInString(data.Audience) > 300 || utf8.RuneCountInString(data.Indicator) > 3000 ||
		utf8.RuneCountInString(data.Outcome) > 3000 ||
		(data.Budget != "" && (len(data.Budget) > 15 || strings.Trim(data.Budget, "0123456789") != "")) {
		c.JSON(400, gin.H{"error": "validation", "message": "Periksa judul, panjang isian, dan estimasi anggaran dalam rupiah."})
		return
	}
	data.PartnerStatement = nil
	s.change(c, a, "community.draft.save", func(ctx context.Context, tx *sql.Tx) (int64, error) {
		var current sql.NullInt64
		var submitted bool
		if !creating {
			var err error
			submitted, err = lockCommunityEditable(ctx, tx, a, id, input.Revision)
			if err != nil {
				return 0, err
			}
			var stored []byte
			if err := tx.QueryRowContext(ctx, "SELECT grant_version_id,payload FROM community_proposals WHERE id=?", id).Scan(&current, &stored); err != nil {
				return 0, err
			}
			var saved communityData
			if err := json.Unmarshal(stored, &saved); err != nil {
				return 0, err
			}
			data.PartnerStatement = saved.PartnerStatement
		}
		selected := current
		if input.GrantVersionID != nil {
			selected = sql.NullInt64{Int64: *input.GrantVersionID, Valid: *input.GrantVersionID != 0}
		}
		if submitted && selected != current {
			return 0, fmt.Errorf("%w: skema usulan revisi tidak dapat diganti", invalidProposal)
		}
		if !selected.Valid {
			var available bool
			err := tx.QueryRowContext(ctx, `SELECT EXISTS (SELECT 1`+communityGrantJoins+
				` WHERE v.institution_id=? AND`+selectableCommunityGrant+`)`, a.tenant).Scan(&available)
			if err != nil {
				return 0, err
			}
			if available {
				return 0, fmt.Errorf("%w: pilih skema untuk usulan Pengabdian", invalidProposal)
			}
		}
		if selected.Valid && selected != current {
			var version int64
			err := tx.QueryRowContext(ctx, `SELECT v.id`+communityGrantJoins+` WHERE v.institution_id=? AND v.id=? AND`+selectableCommunityGrant+
				` LOCK IN SHARE MODE`, a.tenant, selected.Int64).Scan(&version)
			if errors.Is(err, sql.ErrNoRows) {
				return 0, fmt.Errorf("%w: pilih skema dari periode Pengabdian yang masih terbuka", invalidProposal)
			}
			if err != nil {
				return 0, err
			}
		}
		template := communityGeneral
		if selected.Valid {
			if err := tx.QueryRowContext(ctx, "SELECT community_template FROM grant_scheme_versions WHERE institution_id=? AND id=?", a.tenant, selected.Int64).Scan(&template); err != nil {
				return 0, err
			}
		}
		last, unit := 8, "bulan"
		if template == communitySisterSchool {
			last, unit = 12, "minggu"
			if len(data.Members) > 2 {
				return 0, fmt.Errorf("%w: pilih maksimal 2 anggota dosen untuk Sister School", invalidProposal)
			}
		}
		if err := validateCommunitySchedule(data.Schedule, last, unit); err != nil {
			return 0, err
		}
		if len(data.Members) > 0 || len(data.Students) > 0 {
			chair, err := communityChair(ctx, tx, a)
			if err != nil {
				return 0, err
			}
			for _, member := range data.Members {
				if member.ID == 0 || member.ID == chair.ID {
					return 0, fmt.Errorf("%w: pilih dosen anggota selain ketua pelaksana", invalidProposal)
				}
			}
			for _, student := range data.Students {
				if student.ID == 0 {
					return 0, fmt.Errorf("%w: pilih mahasiswa untuk setiap baris tim", invalidProposal)
				}
			}
			if err := validateTeamRefs(ctx, tx, a.tenant, proposalData{Team: data.Members, Students: data.Students}); err != nil {
				return 0, err
			}
		}
		raw, err := json.Marshal(data)
		if err != nil {
			return 0, err
		}
		if creating {
			result, err := tx.ExecContext(ctx, "INSERT INTO community_proposals (institution_id,owner_user_id,title,payload,grant_version_id) VALUES (?,?,?,?,?)", a.tenant, a.ID, input.Title, string(raw), selected)
			if err != nil {
				return 0, err
			}
			return result.LastInsertId()
		}
		_, err = tx.ExecContext(ctx, "UPDATE community_proposals SET title=?,payload=?,grant_version_id=?,revision=revision+1 WHERE id=?", input.Title, string(raw), selected, id)
		return id, err
	})
}

func lockCommunity(ctx context.Context, tx *sql.Tx, a actor, id int64, revision int) error {
	var current int
	var submitted bool
	if err := tx.QueryRowContext(ctx, `SELECT revision,submitted_at IS NOT NULL FROM community_proposals
 WHERE institution_id=? AND owner_user_id=? AND id=? AND is_active FOR UPDATE`, a.tenant, a.ID, id).Scan(&current, &submitted); err != nil {
		return err
	}
	if current != revision || submitted {
		return staleProposal
	}
	return nil
}

func lockCommunityEditable(ctx context.Context, tx *sql.Tx, a actor, id int64, revision int) (bool, error) {
	var current int
	var submitted bool
	var selection string
	if err := tx.QueryRowContext(ctx, `SELECT revision,submitted_at IS NOT NULL,selection_status FROM community_proposals
 WHERE institution_id=? AND owner_user_id=? AND id=? AND is_active FOR UPDATE`, a.tenant, a.ID, id).Scan(&current, &submitted, &selection); err != nil {
		return false, err
	}
	if current != revision || (submitted && selection != "admin_revision") {
		return false, staleProposal
	}
	return submitted, nil
}

func (s service) archiveCommunity(c *gin.Context, a actor) {
	id := target(c)
	var input struct{ Revision int }
	if c.ShouldBindJSON(&input) != nil || id < 1 || input.Revision < 1 {
		c.Status(400)
		return
	}
	s.change(c, a, "community.draft.archive", func(ctx context.Context, tx *sql.Tx) (int64, error) {
		if err := lockCommunity(ctx, tx, a, id, input.Revision); err != nil {
			return 0, err
		}
		_, err := tx.ExecContext(ctx, "UPDATE community_proposals SET is_active=FALSE,revision=revision+1 WHERE id=?", id)
		return id, err
	})
}

func validateCommunitySchedule(schedule []communitySchedule, last int, unit string) error {
	if len(schedule) > 30 {
		return fmt.Errorf("%w: jadwal maksimal 30 kegiatan", invalidProposal)
	}
	for i, row := range schedule {
		if strings.TrimSpace(row.Activity) == "" || utf8.RuneCountInString(row.Activity) > 300 || row.From < 1 || row.To < row.From || row.To > last {
			return fmt.Errorf("%w: periksa nama kegiatan dan rentang %s 1 sampai %d pada baris jadwal %d", invalidProposal, unit, last, i+1)
		}
	}
	return nil
}
