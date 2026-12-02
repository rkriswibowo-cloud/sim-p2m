package iam

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"strings"
	"unicode/utf8"

	"github.com/gin-gonic/gin"
)

func (s service) changeCommunitySelection(c *gin.Context, a actor) {
	id := target(c)
	var input struct {
		Revision     int
		Status, Note string
		ReviewerID   int64
	}
	if id < 1 || c.ShouldBindJSON(&input) != nil || input.Revision < 1 {
		c.Status(400)
		return
	}
	note := strings.TrimSpace(input.Note)
	if utf8.RuneCountInString(note) > 500 || ((input.Status == "admin_revision" || input.Status == "rejected_admin") && note == "") {
		c.JSON(400, gin.H{"message": "Alasan revisi atau penolakan wajib diisi. Catatan maksimal 500 karakter."})
		return
	}
	s.change(c, a, "community.selection."+input.Status, func(ctx context.Context, tx *sql.Tx) (int64, error) {
		p, err := scanFundingProposal(tx.QueryRowContext(ctx, fundingCommunitySource+" AND d.id=? FOR UPDATE", a.tenant, id), a)
		if err != nil {
			return 0, err
		}
		if p.Own {
			return 0, forbidden
		}
		if p.Revision != input.Revision {
			return 0, staleProposal
		}
		if err := ensureSelectionEditable(ctx, tx, a.tenant, "community", id, p.Decision); err != nil {
			return 0, err
		}
		var reviewer *int64
		switch input.Status {
		case "admin_verified", "admin_revision", "rejected_admin":
			if p.Selection != "submitted" && !(p.Selection == "admin_verified" && input.Status != "admin_verified") {
				return 0, invalid
			}
		case "under_review":
			if !p.ReviewRequired || (p.Selection != "admin_verified" && p.Selection != "under_review") || input.ReviewerID < 1 || input.ReviewerID == p.OwnerID {
				return 0, invalid
			}
			eligible, err := lockReadyReviewer(ctx, tx, a.tenant, input.ReviewerID, true, p.OwnerID)
			if err != nil {
				return 0, err
			}
			if !eligible {
				return 0, fmt.Errorf("%w: reviewer belum tertaut dengan akun aktif yang memiliki izin review", invalidProposal)
			}
			reviewer = &input.ReviewerID
		default:
			return 0, invalid
		}
		_, err = tx.ExecContext(ctx, "UPDATE community_proposals SET selection_status=?,selection_note=?,reviewer_user_id=?,revision=revision+1 WHERE institution_id=? AND id=?", input.Status, note, reviewer, a.tenant, id)
		return id, err
	})
}

func (s service) submitCommunityReview(c *gin.Context, a actor) {
	id := target(c)
	var input struct {
		Revision int
		Note     string
	}
	if id < 1 || c.ShouldBindJSON(&input) != nil || input.Revision < 1 {
		c.Status(400)
		return
	}
	note := strings.TrimSpace(input.Note)
	if note == "" || utf8.RuneCountInString(note) > 500 {
		c.JSON(400, gin.H{"message": "Isi hasil review dengan maksimal 500 karakter."})
		return
	}
	s.change(c, a, "community.review.submit", func(ctx context.Context, tx *sql.Tx) (int64, error) {
		p, err := scanFundingProposal(tx.QueryRowContext(ctx, fundingCommunitySource+" AND d.id=? FOR UPDATE", a.tenant, id), a)
		if err != nil {
			return 0, err
		}
		if p.Own || p.ReviewerID == nil || (*p.ReviewerID != a.ID && !a.system()) {
			return 0, forbidden
		}
		if p.Revision != input.Revision {
			return 0, staleProposal
		}
		if !p.ReviewRequired || p.Selection != "under_review" {
			return 0, invalid
		}
		if err := ensureSelectionEditable(ctx, tx, a.tenant, "community", id, p.Decision); err != nil {
			return 0, err
		}
		_, err = tx.ExecContext(ctx, "UPDATE community_proposals SET selection_status='review_completed',selection_note=?,revision=revision+1 WHERE institution_id=? AND id=?", note, a.tenant, id)
		return id, err
	})
}

func (s service) communitySelectionDetail(c *gin.Context, a actor) {
	ctx := c.Request.Context()
	var role string
	admin := a.system() || s.roleForPermission(ctx, a, researchVerify, &role) == nil || s.roleForPermission(ctx, a, researchDecide, &role) == nil || s.roleForPermission(ctx, a, fundingApprove, &role) == nil
	reviewer := s.roleForPermission(ctx, a, researchReview, &role) == nil
	if !admin && !reviewer {
		c.Status(403)
		return
	}
	var raw []byte
	err := s.db.QueryRowContext(ctx, `SELECT payload FROM community_proposals
 WHERE institution_id=? AND id=? AND is_active AND submitted_at IS NOT NULL
 AND (? OR (reviewer_user_id=? AND owner_user_id<>?))`, a.tenant, target(c), admin, a.ID, a.ID).Scan(&raw)
	if err != nil {
		communityReadError(c, err)
		return
	}
	var data communityData
	if err := json.Unmarshal(raw, &data); err != nil {
		c.Status(503)
		return
	}
	if !admin {
		data.PartnerStatement = nil
		data.PartnerIdentifier = ""
	}
	c.JSON(200, data)
}
