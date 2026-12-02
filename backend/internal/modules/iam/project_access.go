package iam

import (
	"context"
	"database/sql"
	"fmt"
	"strconv"

	"github.com/gin-gonic/gin"
)

const projectGrantJoin = `
 JOIN grant_scheme_versions v ON v.institution_id=p.institution_id AND v.id=p.grant_version_id
 JOIN grant_periods g ON g.institution_id=v.institution_id AND g.id=v.period_id`

const lecturerContractAccess = `p.status='submitted' AND p.funding_decision='funded' AND g.program='research' AND g.allow_lecturer_contracts`

const lecturerMonevAccess = `p.status='submitted' AND p.funding_decision='funded' AND g.program='research' AND g.allow_lecturer_monev
 AND EXISTS(SELECT 1 FROM research_projects active_project
  WHERE active_project.institution_id=p.institution_id AND active_project.proposal_id=p.id AND active_project.status='active')`

type lecturerProjectModules struct {
	contracts bool
	monev     bool
}

func (s service) lecturerProjectAvailability(ctx context.Context, user, tenant int64) (map[int64]lecturerProjectModules, error) {
	query := `SELECT p.institution_id,MAX(` + lecturerContractAccess + `),MAX(` + lecturerMonevAccess + `)
 FROM research_proposals p` + projectGrantJoin + ` WHERE p.owner_user_id=?`
	args := []any{user}
	if tenant > 0 {
		query += " AND p.institution_id=?"
		args = append(args, tenant)
	}
	rows, err := s.db.QueryContext(ctx, query+" GROUP BY p.institution_id", args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	items := map[int64]lecturerProjectModules{}
	for rows.Next() {
		var id int64
		var item lecturerProjectModules
		if err := rows.Scan(&id, &item.contracts, &item.monev); err != nil {
			return nil, err
		}
		items[id] = item
	}
	return items, rows.Err()
}

func (s service) projectModule(monev bool, next operation) operation {
	return func(c *gin.Context, a actor) {
		ctx := c.Request.Context()
		verify, decide := s.canManageFunding(ctx, a)
		if verify || decide {
			next(c, a)
			return
		}
		var role string
		if s.roleForPermission(ctx, a, researchApply, &role) != nil {
			c.Status(403)
			return
		}
		available, err := s.lecturerProjectAvailability(ctx, a.ID, a.tenant)
		if err != nil {
			c.Status(503)
			return
		}
		module := available[a.tenant]
		if (monev && !module.monev) || (!monev && !module.contracts) {
			c.Status(403)
			return
		}
		next(c, a)
	}
}

func (s service) changePeriodProjectAccess(c *gin.Context, a actor) {
	id, err := strconv.ParseInt(c.Param("period"), 10, 64)
	var input struct {
		AllowLecturerContracts *bool `json:"allowLecturerContracts"`
		AllowLecturerMonev     *bool `json:"allowLecturerMonev"`
	}
	if err != nil || id < 1 || c.ShouldBindJSON(&input) != nil || (input.AllowLecturerContracts == nil && input.AllowLecturerMonev == nil) {
		c.Status(400)
		return
	}
	s.change(c, a, "grants.period.project-access", func(ctx context.Context, tx *sql.Tx) (int64, error) {
		var program string
		if err := tx.QueryRowContext(ctx, "SELECT program FROM grant_periods WHERE institution_id=? AND id=? FOR UPDATE", a.tenant, id).Scan(&program); err != nil {
			return 0, err
		}
		if program != "research" {
			return 0, fmt.Errorf("%w: pengaturan ini hanya tersedia untuk periode Penelitian", invalidProposal)
		}
		_, err := tx.ExecContext(ctx, `UPDATE grant_periods SET allow_lecturer_contracts=COALESCE(?,allow_lecturer_contracts),
 allow_lecturer_monev=COALESCE(?,allow_lecturer_monev) WHERE institution_id=? AND id=?`, input.AllowLecturerContracts, input.AllowLecturerMonev, a.tenant, id)
		return id, err
	})
}
