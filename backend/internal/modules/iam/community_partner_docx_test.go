package iam

import (
	"archive/zip"
	"bytes"
	"encoding/xml"
	"io"
	"strings"
	"testing"
)

func TestPartnerStatementDocx(t *testing.T) {
	letter := communityPartnerStatement{
		Name: "Kepala Sekolah", Institution: "Sekolah A & B", Position: "Kepala",
		Address: "Jalan Sekolah", Phone: "08123456789", StudyProgram: "Farmasi",
		SupportForm: "Fasilitas", InKind: "Ruang kelas", City: "Sidoarjo", Date: "2026-12-02",
	}
	data, err := buildPartnerStatementDocx(letter, "Program <Literasi>", "Universitas Anwar Medika")
	if err != nil {
		t.Fatal(err)
	}
	document, err := zip.NewReader(bytes.NewReader(data), int64(len(data)))
	if err != nil {
		t.Fatal(err)
	}
	part, err := document.Open("word/document.xml")
	if err != nil {
		t.Fatal(err)
	}
	defer part.Close()

	decoder := xml.NewDecoder(part)
	var text strings.Builder
	for {
		token, err := decoder.Token()
		if err == io.EOF {
			break
		}
		if err != nil {
			t.Fatal(err)
		}
		if content, ok := token.(xml.CharData); ok {
			text.Write(content)
		}
	}
	for _, want := range []string{"SURAT PERNYATAAN", "Sekolah A & B", "Program <Literasi>", "Universitas Anwar Medika", "Ruang kelas", "Sidoarjo, 2 Desember 2026", "TTD + Stempel Mitra", letter.Name} {
		if !strings.Contains(text.String(), want) {
			t.Errorf("missing %q from Word document", want)
		}
	}
}
