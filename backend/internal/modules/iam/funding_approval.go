package iam

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strconv"
	"strings"
	"unicode/utf8"

	"github.com/gin-gonic/gin"
)

const fundingApprove = "funding.approve"

type fundingProposal struct {
	ID             int64                  `json:"id"`
	OwnerID        int64                  `json:"-"`
	Title          string                 `json:"title"`
	Owner          string                 `json:"owner"`
	Scheme         string                 `json:"scheme"`
	Period         string                 `json:"period"`
	Revision       int                    `json:"revision"`
	Selection      string                 `json:"selection"`
	SelectionNote  string                 `json:"selectionNote"`
	Decision       string                 `json:"decision"`
	Budget         string                 `json:"budget"`
	Cap            string                 `json:"cap"`
	Approved       *string                `json:"approved"`
	ReviewRequired bool                   `json:"reviewRequired"`
	ReviewerID     *int64                 `json:"reviewerId"`
	Own            bool                   `json:"own"`
	Recommendation *fundingRecommendation `json:"recommendation,omitempty"`
}

type fundingRecommendation struct {
	ID             int64   `json:"id"`
	Revision       int     `json:"revision"`
	Decision       string  `json:"decision"`
	Amount         *string `json:"amount"`
	Note           string  `json:"note"`
	State          string  `json:"state"`
	AuthorID       int64   `json:"-"`
	Author         string  `json:"author"`
	AuthorRole     string  `json:"authorRole"`
	RecommendedAt  string  `json:"recommendedAt"`
	Resolver       string  `json:"resolver"`
	ResolverRole   string  `json:"resolverRole"`
	ResolvedAt     string  `json:"resolvedAt"`
	ResolutionNote string  `json:"resolutionNote"`
	Mine           bool    `json:"mine"`
}

const fundingResearchSource = `SELECT p.id,p.owner_user_id,p.title,u.display_name,v.scheme_name,g.name,p.revision,p.workflow_status,'',
 p.funding_decision,CAST(p.budget_idr AS CHAR),CAST(v.budget_idr AS CHAR),CAST(p.approved_budget_idr AS CHAR),FALSE,NULL
 FROM research_proposals p
 JOIN users u ON u.id=p.owner_user_id
 JOIN grant_scheme_versions v ON v.institution_id=p.institution_id AND v.id=p.grant_version_id
 JOIN grant_periods g ON g.institution_id=v.institution_id AND g.id=v.period_id
 WHERE p.institution_id=? AND p.status='submitted'`

const fundingCommunitySource = `SELECT d.id,d.owner_user_id,d.title,u.display_name,v.scheme_name,g.name,d.revision,d.selection_status,d.selection_note,
 d.funding_decision,CAST(` + communityRecapBudget + ` AS CHAR),CAST(v.budget_idr AS CHAR),CAST(d.approved_budget_idr AS CHAR),v.community_review_required,d.reviewer_user_id
 FROM community_proposals d
 JOIN users u ON u.id=d.owner_user_id
 JOIN grant_scheme_versions v ON v.institution_id=d.institution_id AND v.id=d.grant_version_id
 JOIN grant_periods g ON g.institution_id=v.institution_id AND g.id=v.period_id
 WHERE d.institution_id=? AND d.is_active AND d.submitted_at IS NOT NULL`

const fundingRecommendationSource = `SELECT f.id,f.proposal_revision,f.decision,CAST(f.amount_idr AS CHAR),f.note,f.state,f.recommended_by,
 COALESCE(u.display_name,''),f.recommended_role,DATE_FORMAT(f.recommended_at,'%Y-%m-%dT%H:%i:%sZ'),
 COALESCE(r.display_name,''),COALESCE(f.resolved_role,''),COALESCE(DATE_FORMAT(f.resolved_at,'%Y-%m-%dT%H:%i:%sZ'),''),f.resolution_note
 FROM funding_recommendations f LEFT JOIN users u ON u.id=f.recommended_by LEFT JOIN users r ON r.id=f.resolved_by
 WHERE f.institution_id=? AND f.program=? AND f.proposal_id=? ORDER BY f.id DESC`

type fundingScanner interface{ Scan(...any) error }

func fundingSource(program string) (query, alias string) {
	if program == "community" {
		return fundingCommunitySource, "d"
	}
	return fundingResearchSource, "p"
}

func scanFundingProposal(row fundingScanner, a actor) (p fundingProposal, err error) {
	err = row.Scan(&p.ID, &p.OwnerID, &p.Title, &p.Owner, &p.Scheme, &p.Period, &p.Revision, &p.Selection, &p.SelectionNote,
		&p.Decision, &p.Budget, &p.Cap, &p.Approved, &p.ReviewRequired, &p.ReviewerID)
	p.Own = p.OwnerID == a.ID
	return
}

func scanFundingRecommendation(row fundingScanner, a actor) (item fundingRecommendation, err error) {
	err = row.Scan(&item.ID, &item.Revision, &item.Decision, &item.Amount, &item.Note, &item.State, &item.AuthorID,
		&item.Author, &item.AuthorRole, &item.RecommendedAt, &item.Resolver, &item.ResolverRole, &item.ResolvedAt, &item.ResolutionNote)
	item.Mine = item.AuthorID == a.ID
	return
}

func fundingProgram(c *gin.Context) (string, bool) {
	program := c.Query("program")
	if program != "research" && program != "community" {
		c.Status(400)
		return "", false
	}
	return program, true
}

func (s service) fundingQueue(c *gin.Context, a actor) {
	program, ok := fundingProgram(c)
	if !ok {
		return
	}
	ctx := c.Request.Context()
	var role string
	canVerify := a.system() || s.roleForPermission(ctx, a, researchVerify, &role) == nil
	canRecommend := a.system() || s.roleForPermission(ctx, a, researchDecide, &role) == nil
	canApprove := a.system() || s.roleForPermission(ctx, a, fundingApprove, &role) == nil
	canReview := program == "community" && s.roleForPermission(ctx, a, researchReview, &role) == nil
	admin := canVerify || canRecommend || canApprove
	if !admin && !canReview {
		c.Status(403)
		return
	}
	query, alias := fundingSource(program)
	before, err := strconv.ParseInt(c.DefaultQuery("before", "0"), 10, 64)
	if err != nil || before < 0 {
		c.Status(400)
		return
	}
	args := []any{a.tenant}
	if !admin {
		query += " AND d.reviewer_user_id=? AND d.owner_user_id<>?"
		args = append(args, a.ID, a.ID)
	}
	if before > 0 {
		query += " AND " + alias + ".id<?"
		args = append(args, before)
	}
	rows, err := s.db.QueryContext(ctx, query+" ORDER BY "+alias+".id DESC LIMIT 51", args...)
	if err != nil {
		c.Status(503)
		return
	}
	defer rows.Close()
	items := []fundingProposal{}
	for rows.Next() {
		item, err := scanFundingProposal(rows, a)
		if err != nil {
			c.Status(503)
			return
		}
		items = append(items, item)
	}
	if rows.Err() != nil {
		c.Status(503)
		return
	}
	rows.Close()
	var next int64
	if len(items) > 50 {
		items = items[:50]
		next = items[49].ID
	}
	for i := range items {
		if !admin {
			items[i].Decision = ""
			items[i].Approved = nil
			items[i].SelectionNote = ""
			continue
		}
		item, err := scanFundingRecommendation(s.db.QueryRowContext(ctx, fundingRecommendationSource+" LIMIT 1", a.tenant, program, items[i].ID), a)
		if err == nil {
			items[i].Recommendation = &item
		} else if !errors.Is(err, sql.ErrNoRows) {
			c.Status(503)
			return
		}
	}
	type reviewer struct {
		ID   int64  `json:"id"`
		Name string `json:"name"`
	}
	reviewers := []reviewer{}
	if canVerify && program == "community" {
		rows, err := s.db.QueryContext(ctx, "SELECT u.id,u.display_name FROM reviewers r"+reviewerLoginEligible+" ORDER BY u.display_name,u.id", a.tenant)
		if err != nil {
			c.Status(503)
			return
		}
		defer rows.Close()
		for rows.Next() {
			var r reviewer
			if rows.Scan(&r.ID, &r.Name) != nil {
				c.Status(503)
				return
			}
			reviewers = append(reviewers, r)
		}
		if rows.Err() != nil {
			c.Status(503)
			return
		}
	}
	c.JSON(200, gin.H{"items": items, "next": next, "canVerify": canVerify, "canRecommend": canRecommend, "canApprove": canApprove, "canReview": canReview, "reviewers": reviewers, "actorId": a.ID})
}

func (s service) fundingHistory(c *gin.Context, a actor) {
	program, ok := fundingProgram(c)
	if !ok {
		return
	}
	ctx := c.Request.Context()
	var role string
	if !a.system() && s.roleForPermission(ctx, a, researchVerify, &role) != nil && s.roleForPermission(ctx, a, researchDecide, &role) != nil && s.roleForPermission(ctx, a, fundingApprove, &role) != nil {
		c.Status(403)
		return
	}
	query, alias := fundingSource(program)
	if _, err := scanFundingProposal(s.db.QueryRowContext(ctx, query+" AND "+alias+".id=?", a.tenant, target(c)), a); err != nil {
		communityReadError(c, err)
		return
	}
	rows, err := s.db.QueryContext(ctx, fundingRecommendationSource, a.tenant, program, target(c))
	if err != nil {
		c.Status(503)
		return
	}
	defer rows.Close()
	items := []fundingRecommendation{}
	for rows.Next() {
		item, err := scanFundingRecommendation(rows, a)
		if err != nil {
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

func ensureSelectionEditable(ctx context.Context, tx *sql.Tx, tenant int64, program string, id int64, decision string) error {
	if decision != "pending" {
		return fmt.Errorf("%w: keputusan pendanaan sudah final", invalidProposal)
	}
	var pending bool
	err := tx.QueryRowContext(ctx, `SELECT EXISTS (SELECT 1 FROM funding_recommendations WHERE institution_id=? AND program=? AND proposal_id=? AND state='pending')`, tenant, program, id).Scan(&pending)
	if err != nil {
		return err
	}
	if pending {
		return fmt.Errorf("%w: rekomendasi masih menunggu persetujuan", invalidProposal)
	}
	return nil
}

func validateFundingAmount(decision, amount, budget, cap string) (*uint64, error) {
	if decision == "not_funded" && (amount == "" || amount == "0") {
		return nil, nil
	}
	n, err := strconv.ParseUint(amount, 10, 64)
	proposed, errBudget := strconv.ParseUint(budget, 10, 64)
	maximum, errCap := strconv.ParseUint(cap, 10, 64)
	if decision != "funded" || err != nil || errBudget != nil || errCap != nil || n == 0 || n > proposed || n > maximum {
		return nil, fmt.Errorf("%w: dana harus positif dan tidak melebihi RAB atau pagu skema", invalidProposal)
	}
	return &n, nil
}

func (s service) recommendFunding(c *gin.Context, a actor) {
	program, ok := fundingProgram(c)
	if !ok {
		return
	}
	id := target(c)
	var input struct {
		Revision               int
		Decision, Amount, Note string
	}
	if id < 1 || c.ShouldBindJSON(&input) != nil || input.Revision < 1 {
		c.Status(400)
		return
	}
	note := strings.TrimSpace(input.Note)
	if utf8.RuneCountInString(note) > 500 || (input.Decision == "not_funded" && note == "") {
		c.JSON(400, gin.H{"message": "Alasan tidak didanai wajib diisi. Catatan maksimal 500 karakter."})
		return
	}
	query, alias := fundingSource(program)
	s.change(c, a, "funding."+program+".recommend", func(ctx context.Context, tx *sql.Tx) (int64, error) {
		p, err := scanFundingProposal(tx.QueryRowContext(ctx, query+" AND "+alias+".id=? FOR UPDATE", a.tenant, id), a)
		if err != nil {
			return 0, err
		}
		if p.Own {
			return 0, forbidden
		}
		if p.Revision != input.Revision {
			return 0, staleProposal
		}
		if err := ensureSelectionEditable(ctx, tx, a.tenant, program, id, p.Decision); err != nil {
			return 0, err
		}
		if p.Selection != "review_completed" && (p.Selection != "admin_verified" || p.ReviewRequired) {
			return 0, fmt.Errorf("%w: selesaikan verifikasi dan review yang diwajibkan", invalidProposal)
		}
		amount, err := validateFundingAmount(input.Decision, strings.TrimSpace(input.Amount), p.Budget, p.Cap)
		if err != nil {
			return 0, err
		}
		result, err := tx.ExecContext(ctx, `INSERT INTO funding_recommendations
 (institution_id,program,proposal_id,proposal_revision,decision,amount_idr,note,recommended_by,recommended_role) VALUES (?,?,?,?,?,?,?,?,?)`,
			a.tenant, program, id, p.Revision, input.Decision, amount, note, a.ID, a.role)
		if err != nil {
			return 0, err
		}
		return result.LastInsertId()
	})
}

func (s service) resolveFunding(c *gin.Context, a actor) {
	program, ok := fundingProgram(c)
	if !ok {
		return
	}
	id := target(c)
	var input struct {
		RecommendationID int64
		Action, Note     string
	}
	if id < 1 || c.ShouldBindJSON(&input) != nil || input.RecommendationID < 1 || (input.Action != "approve" && input.Action != "return") {
		c.Status(400)
		return
	}
	note := strings.TrimSpace(input.Note)
	if utf8.RuneCountInString(note) > 500 || (input.Action == "return" && note == "") {
		c.JSON(400, gin.H{"message": "Alasan pengembalian wajib diisi. Catatan maksimal 500 karakter."})
		return
	}
	query, alias := fundingSource(program)
	s.change(c, a, "funding."+program+"."+input.Action, func(ctx context.Context, tx *sql.Tx) (int64, error) {
		p, err := scanFundingProposal(tx.QueryRowContext(ctx, query+" AND "+alias+".id=? FOR UPDATE", a.tenant, id), a)
		if err != nil {
			return 0, err
		}
		rec, err := scanFundingRecommendation(tx.QueryRowContext(ctx, fundingRecommendationSource+" LIMIT 1 FOR UPDATE", a.tenant, program, id), a)
		if err != nil {
			return 0, err
		}
		if p.Own || rec.Mine {
			return 0, forbidden
		}
		if rec.ID != input.RecommendationID || rec.State != "pending" || p.Decision != "pending" {
			return 0, staleProposal
		}
		state := "returned"
		if input.Action == "approve" {
			if rec.Revision != p.Revision {
				return 0, fmt.Errorf("%w: versi usulan berubah, kembalikan rekomendasi untuk ditinjau ulang", invalidProposal)
			}
			raw := ""
			if rec.Amount != nil {
				raw = *rec.Amount
			}
			amount, err := validateFundingAmount(rec.Decision, raw, p.Budget, p.Cap)
			if err != nil {
				return 0, err
			}
			state = "approved"
			if program == "community" {
				_, err = tx.ExecContext(ctx, "UPDATE community_proposals SET funding_decision=?,approved_budget_idr=?,revision=revision+1 WHERE institution_id=? AND id=?", rec.Decision, amount, a.tenant, id)
			} else {
				_, err = tx.ExecContext(ctx, `UPDATE research_proposals SET funding_decision=?,approved_budget_idr=?,decision_note=?,
 decided_at=UTC_TIMESTAMP(6),decided_by=?,revision=revision+1 WHERE institution_id=? AND id=?`, rec.Decision, amount, rec.Note, a.ID, a.tenant, id)
				if err == nil {
					_, err = tx.ExecContext(ctx, `INSERT INTO proposal_approvals (institution_id,proposal_id,from_status,to_status,actor_user_id,role_name,note,revision)
 VALUES (?,?,?,?,?,?,?,?)`, a.tenant, id, p.Selection, "decision:"+rec.Decision, a.ID, a.role, rec.Note, p.Revision+1)
				}
			}
			if err != nil {
				return 0, err
			}
		}
		_, err = tx.ExecContext(ctx, `UPDATE funding_recommendations SET state=?,resolved_by=?,resolved_role=?,resolved_at=UTC_TIMESTAMP(6),resolution_note=? WHERE id=?`, state, a.ID, a.role, note, rec.ID)
		return rec.ID, err
	})
}
