package iam

import "testing"

func TestCommunityBudget(t *testing.T) {
	items := []communityCost{
		{Category: "materials", Item: "Bahan pelatihan", Reason: "Praktik mitra", Quantity: 3, Price: "75000"},
		{Category: "copies", Item: "Cetak modul", Reason: "Panduan peserta", Quantity: 10, Price: "15000"},
	}
	total, err := communityBudget(items)
	if err != nil || total != "375000" {
		t.Fatalf("total = %q, error = %v", total, err)
	}
	items[1].Item = "Honor pelaksana"
	if _, err := communityBudget(items); err == nil {
		t.Fatal("honor pelaksana accepted")
	}
	items[1].Item = "Cetak modul"
	items[1].Price = "999999999999999"
	if _, err := communityBudget(items); err == nil {
		t.Fatal("out-of-range total accepted")
	}
}

func TestValidateCommunitySchedule(t *testing.T) {
	schedule := []communitySchedule{{Activity: "Pelatihan", From: 8, To: 12}}
	if err := validateCommunitySchedule(schedule, 12, "minggu"); err != nil {
		t.Fatalf("minggu ke-12 harus valid untuk proposal Sister School: %v", err)
	}
	if err := validateCommunitySchedule(schedule, 8, "bulan"); err == nil {
		t.Fatal("rentang proposal Sister School tidak boleh diterima sebagai jadwal bulanan")
	}
	schedule[0].To = 8
	if err := validateCommunitySchedule(schedule, 8, "bulan"); err != nil {
		t.Fatalf("bulan ke-8 harus valid: %v", err)
	}
	schedule[0].From = 0
	if err := validateCommunitySchedule(schedule, 12, "minggu"); err == nil {
		t.Fatal("minggu ke-0 tidak boleh diterima")
	}
}
