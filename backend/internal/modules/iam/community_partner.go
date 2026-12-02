package iam

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/gin-gonic/gin"
)

type communityPartnerStatement struct {
	Name         string `json:"name"`
	Institution  string `json:"institution"`
	Position     string `json:"position"`
	Address      string `json:"address"`
	Phone        string `json:"phone"`
	StudyProgram string `json:"studyProgram"`
	SupportForm  string `json:"supportForm"`
	InKind       string `json:"inKind"`
	InCash       string `json:"inCash"`
	City         string `json:"city"`
	Date         string `json:"date"`
}

func (s service) saveCommunityPartnerStatement(c *gin.Context, a actor) {
	id := target(c)
	var input struct {
		Revision  int                       `json:"revision"`
		Statement communityPartnerStatement `json:"statement"`
	}
	if id < 1 || c.ShouldBindJSON(&input) != nil || input.Revision < 1 {
		c.Status(400)
		return
	}
	letter := &input.Statement
	for _, field := range []struct {
		label    string
		value    *string
		max      int
		required bool
	}{
		{"Nama mitra", &letter.Name, 200, true}, {"Instansi", &letter.Institution, 200, true},
		{"Jabatan", &letter.Position, 120, true}, {"Alamat", &letter.Address, 300, true},
		{"Nomor HP", &letter.Phone, 40, true}, {"Program studi", &letter.StudyProgram, 200, true},
		{"Bentuk dukungan", &letter.SupportForm, 200, true},
		{"Dukungan non-tunai", &letter.InKind, 300, false}, {"Dukungan tunai", &letter.InCash, 120, false},
		{"Tempat penandatanganan", &letter.City, 100, true},
	} {
		*field.value = strings.TrimSpace(*field.value)
		if utf8.RuneCountInString(*field.value) > field.max || (field.required && *field.value == "") {
			c.JSON(400, gin.H{"message": fmt.Sprintf("Isi %s dengan maksimal %d karakter.", field.label, field.max)})
			return
		}
	}
	if _, err := time.Parse(time.DateOnly, letter.Date); err != nil {
		c.JSON(400, gin.H{"message": "Masukkan tanggal penandatanganan yang valid."})
		return
	}
	s.change(c, a, "community.partner_statement.save", func(ctx context.Context, tx *sql.Tx) (int64, error) {
		var revision int
		if err := tx.QueryRowContext(ctx, `SELECT d.revision FROM community_proposals d
 JOIN grant_scheme_versions v ON v.institution_id=d.institution_id AND v.id=d.grant_version_id
 WHERE d.institution_id=? AND d.owner_user_id=? AND d.id=? AND d.is_active
 AND v.community_template='sister_school' FOR UPDATE`, a.tenant, a.ID, id).Scan(&revision); err != nil {
			return 0, err
		}
		if revision != input.Revision {
			return 0, staleProposal
		}

		raw, err := json.Marshal(letter)
		if err != nil {
			return 0, err
		}
		_, err = tx.ExecContext(ctx, `UPDATE community_proposals
 SET payload=JSON_SET(payload,'$.partnerStatement',JSON_EXTRACT(?, '$')),revision=revision+1
 WHERE institution_id=? AND id=?`, string(raw), a.tenant, id)
		return id, err
	})
}
