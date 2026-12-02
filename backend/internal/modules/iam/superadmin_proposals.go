package iam

import (
	"context"
	"database/sql"
	"fmt"
	"sort"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"
)

type superadminProposalItem struct {
	ID              int64  `json:"id"`
	Program         string `json:"program"`
	Title           string `json:"title"`
	OwnerName       string `json:"ownerName"`
	OwnerEmail      string `json:"ownerEmail"`
	PeriodName      string `json:"periodName"`
	SchemeName      string `json:"schemeName"`
	Status          string `json:"status"`
	WorkflowStatus  string `json:"workflowStatus"`
	FundingDecision string `json:"fundingDecision"`
	SubmittedAt     string `json:"submittedAt"`
	UpdatedAt       string `json:"updatedAt"`
}

func (s service) listSuperadminProposals(c *gin.Context, a actor) {
	ctx := c.Request.Context()
	program := strings.TrimSpace(c.Query("program"))
	if program == "" {
		program = "all"
	}
	if program != "all" && program != "research" && program != "community" {
		c.Status(400)
		return
	}
	q := strings.ToLower(strings.TrimSpace(c.Query("q")))
	items := []superadminProposalItem{}

	if program == "all" || program == "research" {
		rows, err := s.db.QueryContext(ctx, `SELECT p.id, p.title, COALESCE(NULLIF(l.name,''), u.display_name, ''), COALESCE(u.email, ''),
 COALESCE(g.name, ''), COALESCE(v.scheme_name, ''), p.status, p.workflow_status, p.funding_decision,
 COALESCE(DATE_FORMAT(p.submitted_at, '%Y-%m-%d %H:%i'), ''), DATE_FORMAT(p.updated_at, '%Y-%m-%d %H:%i')
 FROM research_proposals p
 JOIN users u ON u.id = p.owner_user_id
 LEFT JOIN lecturers l ON l.id = (SELECT t.id FROM lecturers t
  WHERE t.institution_id = p.institution_id AND (t.user_id = p.owner_user_id OR (t.user_id IS NULL AND t.email = u.email))
  ORDER BY (t.user_id IS NOT NULL) DESC, t.is_active DESC, t.id LIMIT 1)
 LEFT JOIN grant_scheme_versions v ON v.institution_id = p.institution_id AND v.id = p.grant_version_id
 LEFT JOIN grant_periods g ON g.institution_id = v.institution_id AND g.id = v.period_id
 WHERE p.institution_id = ?
 ORDER BY p.updated_at DESC, p.id DESC`, a.tenant)
		if err != nil {
			c.Status(503)
			return
		}
		for rows.Next() {
			var item superadminProposalItem
			item.Program = "research"
			if err := rows.Scan(&item.ID, &item.Title, &item.OwnerName, &item.OwnerEmail, &item.PeriodName, &item.SchemeName,
				&item.Status, &item.WorkflowStatus, &item.FundingDecision, &item.SubmittedAt, &item.UpdatedAt); err != nil {
				rows.Close()
				c.Status(503)
				return
			}
			if matchesSuperadminProposalFilter(item, q) {
				items = append(items, item)
			}
		}
		if rows.Err() != nil {
			rows.Close()
			c.Status(503)
			return
		}
		rows.Close()
	}

	if program == "all" || program == "community" {
		rows, err := s.db.QueryContext(ctx, `SELECT d.id, d.title, COALESCE(NULLIF(l.name,''), u.display_name, ''), COALESCE(u.email, ''),
 COALESCE(g.name, ''), COALESCE(v.scheme_name, ''),
 CASE WHEN NOT d.is_active THEN 'archived' WHEN d.submitted_at IS NOT NULL THEN 'submitted' ELSE 'draft' END,
 d.selection_status, d.funding_decision,
 COALESCE(DATE_FORMAT(d.submitted_at, '%Y-%m-%d %H:%i'), ''), DATE_FORMAT(d.updated_at, '%Y-%m-%d %H:%i')
 FROM community_proposals d
 JOIN users u ON u.id = d.owner_user_id
 LEFT JOIN lecturers l ON l.id = (SELECT t.id FROM lecturers t
  WHERE t.institution_id = d.institution_id AND (t.user_id = d.owner_user_id OR (t.user_id IS NULL AND t.email = u.email))
  ORDER BY (t.user_id IS NOT NULL) DESC, t.is_active DESC, t.id LIMIT 1)
 LEFT JOIN grant_scheme_versions v ON v.institution_id = d.institution_id AND v.id = d.grant_version_id
 LEFT JOIN grant_periods g ON g.institution_id = v.institution_id AND g.id = v.period_id
 WHERE d.institution_id = ?
 ORDER BY d.updated_at DESC, d.id DESC`, a.tenant)
		if err != nil {
			c.Status(503)
			return
		}
		for rows.Next() {
			var item superadminProposalItem
			item.Program = "community"
			if err := rows.Scan(&item.ID, &item.Title, &item.OwnerName, &item.OwnerEmail, &item.PeriodName, &item.SchemeName,
				&item.Status, &item.WorkflowStatus, &item.FundingDecision, &item.SubmittedAt, &item.UpdatedAt); err != nil {
				rows.Close()
				c.Status(503)
				return
			}
			if matchesSuperadminProposalFilter(item, q) {
				items = append(items, item)
			}
		}
		if rows.Err() != nil {
			rows.Close()
			c.Status(503)
			return
		}
		rows.Close()
	}

	sort.SliceStable(items, func(i, j int) bool {
		if items[i].UpdatedAt != items[j].UpdatedAt {
			return items[i].UpdatedAt > items[j].UpdatedAt
		}
		return items[i].ID > items[j].ID
	})

	c.JSON(200, gin.H{"items": items})
}

func matchesSuperadminProposalFilter(item superadminProposalItem, q string) bool {
	if q == "" {
		return true
	}
	return strings.Contains(strings.ToLower(item.Title), q) ||
		strings.Contains(strings.ToLower(item.OwnerName), q) ||
		strings.Contains(strings.ToLower(item.OwnerEmail), q) ||
		strings.Contains(strings.ToLower(item.SchemeName), q) ||
		strings.Contains(strings.ToLower(item.PeriodName), q) ||
		strings.Contains(strings.ToLower(item.Status), q) ||
		strings.Contains(strings.ToLower(item.WorkflowStatus), q) ||
		strings.Contains(strings.ToLower(item.FundingDecision), q)
}

func deleteResearchProposalCascade(ctx context.Context, tx *sql.Tx, tenant, proposalID int64) error {
	steps := []struct {
		query string
		args  []any
	}{
		{"DELETE FROM funding_recommendations WHERE institution_id=? AND program='research' AND proposal_id=?", []any{tenant, proposalID}},
		{"DELETE FROM research_projects WHERE institution_id=? AND proposal_id=?", []any{tenant, proposalID}},
		{"DELETE FROM research_journal_evidence WHERE journal_id IN (SELECT id FROM research_journal WHERE proposal_id=?)", []any{proposalID}},
		{"DELETE FROM research_journal WHERE proposal_id=?", []any{proposalID}},
		{"DELETE FROM research_reports WHERE proposal_id=?", []any{proposalID}},
		{"DELETE FROM progress_report_uploads WHERE proposal_id=?", []any{proposalID}},
		{"DELETE FROM research_achievement_uploads WHERE proposal_id=?", []any{proposalID}},
		{"DELETE FROM research_proposal_images WHERE proposal_id=?", []any{proposalID}},
	}
	for _, step := range steps {
		if _, err := tx.ExecContext(ctx, step.query, step.args...); err != nil {
			return err
		}
	}
	res, err := tx.ExecContext(ctx, "DELETE FROM research_proposals WHERE institution_id=? AND id=?", tenant, proposalID)
	if err != nil {
		return err
	}
	affected, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if affected == 0 {
		return sql.ErrNoRows
	}
	return nil
}

func deleteCommunityProposalCascade(ctx context.Context, tx *sql.Tx, tenant, proposalID int64) error {
	steps := []struct {
		query string
		args  []any
	}{
		{"DELETE FROM funding_recommendations WHERE institution_id=? AND program='community' AND proposal_id=?", []any{tenant, proposalID}},
		{"DELETE FROM community_journal WHERE proposal_id=?", []any{proposalID}},
		{"DELETE FROM community_final_reports WHERE proposal_id=?", []any{proposalID}},
	}
	for _, step := range steps {
		if _, err := tx.ExecContext(ctx, step.query, step.args...); err != nil {
			return err
		}
	}
	res, err := tx.ExecContext(ctx, "DELETE FROM community_proposals WHERE institution_id=? AND id=?", tenant, proposalID)
	if err != nil {
		return err
	}
	affected, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if affected == 0 {
		return sql.ErrNoRows
	}
	return nil
}

func deleteAllResearchProposalsCascade(ctx context.Context, tx *sql.Tx, tenant int64) (int64, error) {
	steps := []struct {
		query string
		args  []any
	}{
		{"DELETE FROM funding_recommendations WHERE institution_id=? AND program='research'", []any{tenant}},
		{"DELETE FROM research_projects WHERE institution_id=?", []any{tenant}},
		{"DELETE FROM research_journal_evidence WHERE journal_id IN (SELECT id FROM research_journal WHERE proposal_id IN (SELECT id FROM research_proposals WHERE institution_id=?))", []any{tenant}},
		{"DELETE FROM research_journal WHERE proposal_id IN (SELECT id FROM research_proposals WHERE institution_id=?)", []any{tenant}},
		{"DELETE FROM research_reports WHERE proposal_id IN (SELECT id FROM research_proposals WHERE institution_id=?)", []any{tenant}},
		{"DELETE FROM progress_report_uploads WHERE proposal_id IN (SELECT id FROM research_proposals WHERE institution_id=?)", []any{tenant}},
		{"DELETE FROM research_achievement_uploads WHERE proposal_id IN (SELECT id FROM research_proposals WHERE institution_id=?)", []any{tenant}},
		{"DELETE FROM research_proposal_images WHERE proposal_id IN (SELECT id FROM research_proposals WHERE institution_id=?)", []any{tenant}},
	}
	for _, step := range steps {
		if _, err := tx.ExecContext(ctx, step.query, step.args...); err != nil {
			return 0, err
		}
	}
	res, err := tx.ExecContext(ctx, "DELETE FROM research_proposals WHERE institution_id=?", tenant)
	if err != nil {
		return 0, err
	}
	return res.RowsAffected()
}

func deleteAllCommunityProposalsCascade(ctx context.Context, tx *sql.Tx, tenant int64) (int64, error) {
	steps := []struct {
		query string
		args  []any
	}{
		{"DELETE FROM funding_recommendations WHERE institution_id=? AND program='community'", []any{tenant}},
		{"DELETE FROM community_journal WHERE proposal_id IN (SELECT id FROM community_proposals WHERE institution_id=?)", []any{tenant}},
		{"DELETE FROM community_final_reports WHERE proposal_id IN (SELECT id FROM community_proposals WHERE institution_id=?)", []any{tenant}},
	}
	for _, step := range steps {
		if _, err := tx.ExecContext(ctx, step.query, step.args...); err != nil {
			return 0, err
		}
	}
	res, err := tx.ExecContext(ctx, "DELETE FROM community_proposals WHERE institution_id=?", tenant)
	if err != nil {
		return 0, err
	}
	return res.RowsAffected()
}

func (s service) deleteSuperadminProposal(c *gin.Context, a actor) {
	program := c.Param("program")
	id, err := strconv.ParseInt(c.Param("target"), 10, 64)
	if err != nil || id < 1 || (program != "research" && program != "community") {
		c.Status(400)
		return
	}
	s.change(c, a, fmt.Sprintf("superadmin.proposal.%s.delete", program), func(ctx context.Context, tx *sql.Tx) (int64, error) {
		if program == "research" {
			return id, deleteResearchProposalCascade(ctx, tx, a.tenant, id)
		}
		return id, deleteCommunityProposalCascade(ctx, tx, a.tenant, id)
	})
}

func (s service) deleteAllSuperadminProposals(c *gin.Context, a actor) {
	program := strings.TrimSpace(c.Query("program"))
	if program == "" {
		program = "all"
	}
	if program != "all" && program != "research" && program != "community" {
		c.Status(400)
		return
	}
	s.change(c, a, fmt.Sprintf("superadmin.proposal.%s.delete-all", program), func(ctx context.Context, tx *sql.Tx) (int64, error) {
		var total int64
		if program == "all" || program == "research" {
			n, err := deleteAllResearchProposalsCascade(ctx, tx, a.tenant)
			if err != nil {
				return 0, err
			}
			total += n
		}
		if program == "all" || program == "community" {
			n, err := deleteAllCommunityProposalsCascade(ctx, tx, a.tenant)
			if err != nil {
				return 0, err
			}
			total += n
		}
		return total, nil
	})
}
