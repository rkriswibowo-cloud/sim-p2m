package iam

import (
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"simp2m/backend/internal/modules/auth"
)

func TestSuperadminProposalAuthorization(t *testing.T) {
	gin.SetMode(gin.TestMode)
	svc := service{}

	cases := []struct {
		name string
		act  actor
		want bool
	}{
		{
			name: "superadmin production allowed",
			act:  actor{Identity: auth.Identity{ID: 1, Role: "superadmin"}, mode: "production", role: "superadmin"},
			want: true,
		},
		{
			name: "superadmin trial-admin allowed",
			act:  actor{Identity: auth.Identity{ID: 1, Role: "superadmin"}, mode: "trial", role: "trial-admin"},
			want: true,
		},
		{
			name: "superadmin trial-reader denied",
			act:  actor{Identity: auth.Identity{ID: 1, Role: "superadmin"}, mode: "trial", role: "trial-reader"},
			want: false,
		},
		{
			name: "member admin lppm denied",
			act:  actor{Identity: auth.Identity{ID: 2, Role: "member"}, mode: "production", role: "admin_lppm"},
			want: false,
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			rec := httptest.NewRecorder()
			ctx, _ := gin.CreateTestContext(rec)
			ctx.Params = gin.Params{{Key: "institution", Value: "1"}}
			a := tc.act
			got := svc.authorize(ctx, &a, "system")
			if got != tc.want {
				t.Fatalf("authorize() = %v, want %v (status %d)", got, tc.want, rec.Code)
			}
			if !tc.want && rec.Code != 403 {
				t.Fatalf("status = %d, want 403", rec.Code)
			}
		})
	}
}

func TestMatchesSuperadminProposalFilter(t *testing.T) {
	item := superadminProposalItem{
		ID:              10,
		Program:         "research",
		Title:           "Optimasi Smart Farming Berbasis IoT",
		OwnerName:       "Dr. Budi Santoso",
		OwnerEmail:      "budi@uam.ac.id",
		PeriodName:      "Hibah 2026",
		SchemeName:      "Penelitian Dasar",
		Status:          "submitted",
		WorkflowStatus:  "approved",
		FundingDecision: "funded",
	}
	if !matchesSuperadminProposalFilter(item, "") {
		t.Fatal("empty query should match")
	}
	for _, q := range []string{"smart farming", "budi", "uam.ac.id", "dasar", "2026", "funded"} {
		if !matchesSuperadminProposalFilter(item, q) {
			t.Fatalf("expected query %q to match", q)
		}
	}
	if matchesSuperadminProposalFilter(item, "sister school") {
		t.Fatal("unexpected match for unrelated query")
	}
}
