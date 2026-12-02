package iam

import (
	"errors"
	"testing"
)

func TestFundingAmountLimits(t *testing.T) {
	for _, tt := range []struct {
		name, decision, amount, rab, cap string
		valid                            bool
	}{
		{"max equals RAB", "funded", "2700000", "2700000", "3000000", true},
		{"over RAB", "funded", "2800000", "2700000", "3000000", false},
		{"over grant limit", "funded", "3100000", "3200000", "3000000", false},
		{"zero funded", "funded", "0", "2700000", "3000000", false},
		{"no funding", "not_funded", "", "2700000", "3000000", true},
		{"budget on rejection", "not_funded", "100", "2700000", "3000000", false},
	} {
		t.Run(tt.name, func(t *testing.T) {
			amount, err := validateFundingAmount(tt.decision, tt.amount, tt.rab, tt.cap)
			if tt.valid && err != nil {
				t.Fatal(err)
			}
			if !tt.valid && !errors.Is(err, invalidProposal) {
				t.Fatalf("expected a validation error, got %v", err)
			}
			if tt.valid && (amount != nil) != (tt.decision == "funded") {
				t.Fatalf("unexpected amount %v", amount)
			}
		})
	}
}
