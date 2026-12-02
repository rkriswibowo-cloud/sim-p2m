package iam

import (
	"github.com/gin-gonic/gin"
)

const communityRecapSource = `
 FROM community_proposals d
 JOIN grant_scheme_versions v ON v.institution_id=d.institution_id AND v.id=d.grant_version_id
 JOIN grant_periods g ON g.institution_id=v.institution_id AND g.id=v.period_id
`
const communityRecapWhere = " WHERE d.institution_id=? AND d.is_active AND d.submitted_at IS NOT NULL AND g.program='community'"
const communityRecapBudget = `CAST(COALESCE(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(d.payload,'$.budget')),''),'0') AS UNSIGNED)`

func (s service) communityRecapSummary(c *gin.Context, a actor) {
	ctx := c.Request.Context()
	where, args := recapFilters(c, communityRecapWhere, []any{a.tenant}, "d")
	var submitted int
	var budget string
	if err := s.db.QueryRowContext(ctx, `SELECT COUNT(*),CAST(COALESCE(SUM(`+communityRecapBudget+`),0) AS CHAR)`+
		communityRecapSource+where, args...).Scan(&submitted, &budget); err != nil {
		c.Status(503)
		return
	}
	years, periods, schemes, err := s.recapOptions(ctx, communityRecapSource+communityRecapWhere, a.tenant)
	if err != nil {
		c.Status(503)
		return
	}
	c.JSON(200, gin.H{"submitted": submitted, "institutionWide": true, "proposedBudget": budget, "years": years, "periods": periods, "schemes": schemes})
}

func (s service) communityRecapSubmissions(c *gin.Context, a actor, page int64, pageSize int) {
	where, args := recapFilters(c, communityRecapWhere, []any{a.tenant}, "d")
	rows, err := s.db.QueryContext(c.Request.Context(), `SELECT d.id,COALESCE(NULLIF(l.name,''),u.display_name),
 d.title,v.scheme_name,g.budget_year,g.name,DATE_FORMAT(d.submitted_at,'%Y-%m-%d'),
 CAST(`+communityRecapBudget+` AS CHAR),d.selection_status,d.funding_decision,CAST(d.approved_budget_idr AS CHAR),
 COALESCE((SELECT f.state FROM funding_recommendations f WHERE f.institution_id=d.institution_id AND f.program='community'
 AND f.proposal_id=d.id ORDER BY f.id DESC LIMIT 1),'')`+communityRecapSource+`
 JOIN users u ON u.id=d.owner_user_id
 LEFT JOIN lecturers l ON l.id=(SELECT t.id FROM lecturers t
 WHERE t.institution_id=d.institution_id AND (t.user_id=d.owner_user_id OR (t.user_id IS NULL AND t.email=u.email))
 ORDER BY (t.user_id IS NOT NULL) DESC,t.is_active DESC,t.id LIMIT 1)`+where+
		" ORDER BY d.submitted_at DESC,d.id DESC LIMIT ? OFFSET ?", append(args, pageSize+1, (page-1)*int64(pageSize))...)
	if err != nil {
		c.Status(503)
		return
	}
	defer rows.Close()
	type submission struct {
		ID              int64   `json:"id"`
		Lecturer        string  `json:"lecturer"`
		Title           string  `json:"title"`
		Scheme          string  `json:"scheme"`
		Year            int     `json:"year"`
		Period          string  `json:"period"`
		SubmittedAt     string  `json:"submittedAt"`
		Budget          string  `json:"budget"`
		WorkflowStatus  string  `json:"workflowStatus"`
		FundingDecision string  `json:"fundingDecision"`
		ApprovedBudget  *string `json:"approvedBudget"`
		ApprovalStatus  string  `json:"approvalStatus"`
	}
	items := []submission{}
	for rows.Next() {
		var item submission
		if err := rows.Scan(&item.ID, &item.Lecturer, &item.Title, &item.Scheme, &item.Year, &item.Period, &item.SubmittedAt, &item.Budget, &item.WorkflowStatus, &item.FundingDecision, &item.ApprovedBudget, &item.ApprovalStatus); err != nil {
			c.Status(503)
			return
		}
		items = append(items, item)
	}
	if rows.Err() != nil {
		c.Status(503)
		return
	}
	hasNext := len(items) > pageSize
	if hasNext {
		items = items[:pageSize]
	}
	c.JSON(200, gin.H{"items": items, "hasNext": hasNext, "start": (page-1)*int64(pageSize) + 1})
}
