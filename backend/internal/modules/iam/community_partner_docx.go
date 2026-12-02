package iam

import (
	"encoding/json"
	"mime"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
)

func (s service) exportCommunityPartnerStatement(c *gin.Context, a actor) {
	id := target(c)
	var title, institution string
	var raw []byte
	err := s.db.QueryRowContext(c.Request.Context(), `SELECT d.title,i.name,JSON_EXTRACT(d.payload,'$.partnerStatement')
 FROM community_proposals d
 JOIN institutions i ON i.id=d.institution_id
 JOIN grant_scheme_versions v ON v.institution_id=d.institution_id AND v.id=d.grant_version_id
 WHERE d.institution_id=? AND d.owner_user_id=? AND d.id=? AND d.is_active
   AND v.community_template='sister_school'`, a.tenant, a.ID, id).Scan(&title, &institution, &raw)
	if err != nil {
		communityReadError(c, err)
		return
	}
	var letter *communityPartnerStatement
	if len(raw) > 0 && json.Unmarshal(raw, &letter) != nil {
		c.Status(503)
		return
	}
	if letter == nil {
		c.Status(404)
		return
	}

	document, err := buildPartnerStatementDocx(*letter, title, institution)
	if err != nil {
		c.Status(500)
		return
	}
	filename := safeDocxFilename("Surat_Pernyataan_Mitra_Sister_School", id)
	c.Header("Content-Disposition", mime.FormatMediaType("attachment", map[string]string{"filename": filename}))
	c.Header("Cache-Control", "private, no-store")
	c.Data(200, "application/vnd.openxmlformats-officedocument.wordprocessingml.document", document)
}

func buildPartnerStatementDocx(letter communityPartnerStatement, title, institution string) ([]byte, error) {
	date, err := time.Parse(time.DateOnly, letter.Date)
	if err != nil {
		return nil, err
	}
	var body strings.Builder
	body.WriteString(docxParagraph("", false, 22, "left", 120))
	body.WriteString(docxParagraph("SURAT PERNYATAAN", true, 26, "center", 240))
	body.WriteString(docxParagraph("Yang bertanda tangan di bawah ini:", false, 22, "left", 120))
	body.WriteString(partnerStatementDocxDetails([][2]string{
		{"Nama", letter.Name}, {"Instansi", letter.Institution}, {"Jabatan", letter.Position},
		{"Alamat", letter.Address}, {"Nomor Handphone", letter.Phone},
	}))
	body.WriteString(docxParagraph("Dengan ini menyatakan bersedia menjadi mitra terhadap pengabdian kepada masyarakat.", false, 22, "left", 120))
	body.WriteString(partnerStatementDocxDetails([][2]string{
		{"Program Studi", letter.StudyProgram}, {"Nama Universitas", institution}, {"Judul Proposal", title},
		{"Bentuk Dukungan", letter.SupportForm}, {"In kind", letter.InKind}, {"In cash", letter.InCash},
	}))
	body.WriteString(docxParagraph("Saya menyatakan bahwa saya tidak memiliki afiliasi atau hubungan keluarga dengan tim pengusul. Demikian pernyataan ini saya buat dengan sebenar-benarnya untuk digunakan sebagaimana mestinya.", false, 22, "both", 300))
	for _, paragraph := range []string{
		docxParagraph(letter.City+", "+formatIndonesianDate(date), false, 22, "right", 160),
		docxParagraph("(TTD + Stempel Mitra)", false, 22, "right", 900),
	} {
		body.WriteString(strings.Replace(paragraph, "<w:pPr>", "<w:pPr><w:keepNext/>", 1))
	}
	body.WriteString(docxParagraph(letter.Name, true, 22, "right", 0))
	return buildDocxBytes(body.String())
}

func partnerStatementDocxDetails(rows [][2]string) string {
	var body strings.Builder
	body.WriteString(`<w:tbl><w:tblPr><w:tblW w:w="7900" w:type="dxa"/><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid><w:gridCol w:w="2450"/><w:gridCol w:w="250"/><w:gridCol w:w="5200"/></w:tblGrid>`)
	for _, row := range rows {
		value := row[1]
		if value == "" {
			value = "—"
		}
		body.WriteString(`<w:tr><w:trPr><w:cantSplit/></w:trPr>`)
		for _, cell := range []string{row[0], ":", value} {
			body.WriteString("<w:tc>")
			body.WriteString(docxParagraph(cell, false, 22, "left", 50))
			body.WriteString("</w:tc>")
		}
		body.WriteString("</w:tr>")
	}
	body.WriteString("</w:tbl>")
	body.WriteString(docxParagraph("", false, 12, "left", 0))
	return body.String()
}
