package iam

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/go-sql-driver/mysql"
	"simp2m/backend/internal/modules/auth"
)

const reviewerLoginEligible = ` JOIN users u ON u.id=r.user_id AND u.is_active AND u.password_hash NOT LIKE 'lecturer-pending:%'
 JOIN memberships m ON m.institution_id=r.institution_id AND m.user_id=r.user_id AND m.is_active
 WHERE r.institution_id=? AND r.is_active AND EXISTS (
 SELECT 1 FROM effective_membership_permissions p WHERE p.institution_id=r.institution_id AND p.user_id=r.user_id AND p.permission_code='research.review')`

func lockReadyReviewer(ctx context.Context, tx *sql.Tx, tenant, id int64, byUser bool, owner int64) (bool, error) {
	column := "r.id"
	if byUser {
		column = "r.user_id"
	}
	var reviewerID int64
	err := tx.QueryRowContext(ctx, "SELECT r.id FROM reviewers r"+reviewerLoginEligible+" AND "+column+"=? AND r.user_id<>? FOR UPDATE", tenant, id, owner).Scan(&reviewerID)
	if errors.Is(err, sql.ErrNoRows) {
		return false, nil
	}
	return err == nil, err
}

func (s service) reviewerAccountOptions(c *gin.Context, a actor) {
	ctx := c.Request.Context()
	rows, err := s.db.QueryContext(ctx, `SELECT u.id,u.display_name,u.email,u.password_hash LIKE 'lecturer-pending:%',
 EXISTS (SELECT 1 FROM membership_permissions p WHERE p.institution_id=m.institution_id AND p.user_id=u.id),
 EXISTS (SELECT 1 FROM effective_membership_permissions p WHERE p.institution_id=m.institution_id AND p.user_id=u.id AND p.permission_code=?)
 FROM memberships m JOIN users u ON u.id=m.user_id AND u.is_active
 WHERE m.institution_id=? AND m.is_active ORDER BY u.display_name,u.id`, researchReview, a.tenant)
	if err != nil {
		c.Status(503)
		return
	}
	defer rows.Close()
	type account struct {
		ID            int64  `json:"id"`
		Name          string `json:"name"`
		NeedsPassword bool   `json:"needsPassword"`
		Email         string `json:"email"`
		Custom        bool   `json:"custom"`
		CanReview     bool   `json:"canReview"`
	}
	items := []account{}
	for rows.Next() {
		var item account
		if err := rows.Scan(&item.ID, &item.Name, &item.Email, &item.NeedsPassword, &item.Custom, &item.CanReview); err != nil {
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

func reviewerRole(ctx context.Context, tx *sql.Tx, tenant int64) (int64, error) {
	var id int64
	err := tx.QueryRowContext(ctx, `SELECT r.id FROM roles r
 JOIN role_permissions p ON p.role_id=r.id AND p.permission_code=?
 WHERE r.institution_id=? AND r.is_active AND NOT EXISTS
 (SELECT 1 FROM role_permissions x WHERE x.role_id=r.id AND x.permission_code<>?)
 ORDER BY (r.name='Reviewer') DESC,r.id LIMIT 1`, researchReview, tenant, researchReview).Scan(&id)
	if err == nil {
		return id, nil
	}
	if !errors.Is(err, sql.ErrNoRows) {
		return 0, err
	}
	row, err := tx.ExecContext(ctx, "INSERT INTO roles (institution_id,name) VALUES (?,'Reviewer')", tenant)
	var duplicate *mysql.MySQLError
	if errors.As(err, &duplicate) && duplicate.Number == 1062 {
		return 0, fmt.Errorf("%w: aktifkan role Reviewer dengan izin khusus review atau siapkan role reviewer tersendiri di Pengguna & Role", invalidProposal)
	}
	if err != nil {
		return 0, err
	}
	id, err = row.LastInsertId()
	if err != nil {
		return 0, err
	}
	_, err = tx.ExecContext(ctx, "INSERT INTO role_permissions (role_id,permission_code) VALUES (?,?)", id, researchReview)
	return id, err
}

func (s service) saveReviewerAccount(c *gin.Context, a actor) {
	id := target(c)
	var input struct {
		UserID            int64
		Create, GrantRole bool
		Email, Password   string
	}
	if id < 1 || c.ShouldBindJSON(&input) != nil || input.UserID < 0 || (input.Create && input.UserID != 0) || (!input.Create && input.Password != "") || (!input.Create && input.UserID == 0 && input.GrantRole) {
		c.Status(400)
		return
	}
	var email, hash string
	if input.Create {
		var ok bool
		email, ok = auth.NormalizeEmail(input.Email)
		if !ok {
			c.JSON(400, gin.H{"message": "Masukkan alamat email login yang valid."})
			return
		}
		var err error
		hash, err = auth.HashPassword(input.Password)
		if err != nil {
			c.JSON(400, gin.H{"message": "Gunakan sandi awal dengan minimal 12 karakter dan maksimal 256 byte."})
			return
		}
	}
	s.change(c, a, "reviewer.account.save", func(ctx context.Context, tx *sql.Tx) (int64, error) {
		// Serialize role provisioning in this institution.
		var scope int64
		if err := tx.QueryRowContext(ctx, "SELECT id FROM institutions WHERE id=? AND is_active FOR UPDATE", a.tenant).Scan(&scope); err != nil {
			return 0, err
		}
		var name, contact string
		var current sql.NullInt64
		if err := tx.QueryRowContext(ctx, `SELECT name,COALESCE(email,''),user_id FROM reviewers
 WHERE institution_id=? AND id=? AND is_active FOR UPDATE`, a.tenant, id).Scan(&name, &contact, &current); err != nil {
			return 0, err
		}
		var hasAssignments bool
		if err := tx.QueryRowContext(ctx, `SELECT EXISTS(SELECT 1 FROM proposal_reviewer_assignments
 WHERE institution_id=? AND reviewer_id=?) OR EXISTS(SELECT 1 FROM community_proposals
 WHERE institution_id=? AND reviewer_user_id=?)`, a.tenant, id, a.tenant, current).Scan(&hasAssignments); err != nil {
			return 0, err
		}
		userID := input.UserID
		if hasAssignments && current.Valid && (input.Create || current.Int64 != userID) {
			return 0, fmt.Errorf("%w: profil dengan riwayat penugasan tidak bisa dipindahkan ke akun lain; cabut role jika akses perlu dihentikan", invalidProposal)
		}
		if input.Create {
			if current.Valid {
				return 0, fmt.Errorf("%w: profil ini sudah tertaut ke akun login", invalidProposal)
			}
			if hasAssignments && !strings.EqualFold(contact, email) {
				return 0, fmt.Errorf("%w: gunakan email yang tercatat pada penugasan lama", invalidProposal)
			}
			if len([]rune(name)) > 160 {
				return 0, fmt.Errorf("%w: nama akun maksimal 160 karakter", invalidProposal)
			}
			res, err := tx.ExecContext(ctx, "INSERT INTO users (email,display_name,password_hash) VALUES (?,?,?)", email, name, hash)
			var duplicate *mysql.MySQLError
			if errors.As(err, &duplicate) && duplicate.Number == 1062 {
				return 0, fmt.Errorf("%w: email sudah memiliki akun login; gunakan Tautkan Akun", invalidProposal)
			}
			if err != nil {
				return 0, err
			}
			userID, err = res.LastInsertId()
			if err != nil {
				return 0, err
			}
			if _, err = tx.ExecContext(ctx, "INSERT INTO memberships (institution_id,user_id) VALUES (?,?)", a.tenant, userID); err != nil {
				return 0, err
			}
		}
		if userID == 0 {
			if hasAssignments {
				return 0, fmt.Errorf("%w: profil dengan penugasan tidak bisa dilepas; cabut role untuk menghentikan akses", invalidProposal)
			}
			_, err := tx.ExecContext(ctx, "UPDATE reviewers SET user_id=NULL WHERE institution_id=? AND id=?", a.tenant, id)
			return id, err
		}
		var login string
		var custom bool
		if err := tx.QueryRowContext(ctx, `SELECT u.email,EXISTS(SELECT 1 FROM membership_permissions p WHERE p.institution_id=m.institution_id AND p.user_id=u.id)
 FROM memberships m JOIN users u ON u.id=m.user_id AND u.is_active
 WHERE m.institution_id=? AND m.user_id=? AND m.is_active FOR UPDATE`, a.tenant, userID).Scan(&login, &custom); err != nil {
			return 0, err
		}
		if hasAssignments && !current.Valid && !strings.EqualFold(contact, login) {
			return 0, fmt.Errorf("%w: gunakan akun yang cocok dengan email pada penugasan lama", invalidProposal)
		}
		if input.Create || input.GrantRole {
			if custom {
				return 0, fmt.Errorf("%w: akun ini memakai izin khusus. Tautkan tanpa menambah role, lalu periksa akses di Pengguna & Role", invalidProposal)
			}
			roleID, err := reviewerRole(ctx, tx, a.tenant)
			if err != nil {
				return 0, err
			}
			if _, err = tx.ExecContext(ctx, `INSERT INTO user_role_assignments (institution_id,user_id,role_id) VALUES (?,?,?)
 ON DUPLICATE KEY UPDATE role_id=VALUES(role_id)`, a.tenant, userID, roleID); err != nil {
				return 0, err
			}
		}
		_, err := tx.ExecContext(ctx, "UPDATE reviewers SET user_id=? WHERE institution_id=? AND id=?", userID, a.tenant, id)
		var duplicate *mysql.MySQLError
		if errors.As(err, &duplicate) && duplicate.Number == 1062 {
			return 0, fmt.Errorf("%w: akun sudah tertaut ke profil Reviewer lain di institusi ini", invalidProposal)
		}
		return id, err
	})
}
