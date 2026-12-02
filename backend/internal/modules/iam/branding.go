package iam

import (
	"bytes"
	"context"
	"database/sql"
	"errors"
	"image"
	_ "image/jpeg"
	_ "image/png"
	"io"
	"net/http"
	"strings"
	"unicode/utf8"

	"github.com/gin-gonic/gin"
)

const logoLimit = 2 << 20
const faviconLimit = 256 << 10
const loginBgLimit = 10 << 20

func (s service) getBranding(c *gin.Context) {
	c.Header("Cache-Control", "no-store")
	systemName, websiteName := "SIM-P2M", "SIM-P2M | Universitas Anwar Medika"
	var revision string
	var logo, favicon, loginBg bool
	err := s.db.QueryRowContext(c.Request.Context(), `SELECT system_name, website_name,
		logo IS NOT NULL, favicon IS NOT NULL, login_bg IS NOT NULL, revision FROM site_branding WHERE id=1`).
		Scan(&systemName, &websiteName, &logo, &favicon, &loginBg, &revision)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		c.Status(http.StatusServiceUnavailable)
		return
	}
	result := gin.H{"systemName": systemName, "websiteName": websiteName, "logoUrl": nil, "faviconUrl": nil, "loginBgUrl": nil}
	if logo {
		result["logoUrl"] = "/api/v1/branding/logo?v=" + revision
	}
	if favicon {
		result["faviconUrl"] = "/api/v1/branding/favicon?v=" + revision
	}
	if loginBg {
		result["loginBgUrl"] = "/api/v1/branding/login-bg?v=" + revision
	}
	c.JSON(http.StatusOK, result)
}

func (s service) brandingImage(c *gin.Context) {
	c.Header("Cache-Control", "no-store")
	c.Header("X-Content-Type-Options", "nosniff")
	var query string
	switch c.Param("asset") {
	case "logo":
		query = "SELECT logo FROM site_branding WHERE id=1"
	case "favicon":
		query = "SELECT favicon FROM site_branding WHERE id=1"
	case "login-bg":
		query = "SELECT login_bg FROM site_branding WHERE id=1"
	default:
		c.Status(http.StatusNotFound)
		return
	}
	var data []byte
	err := s.db.QueryRowContext(c.Request.Context(), query).Scan(&data)
	switch {
	case errors.Is(err, sql.ErrNoRows):
		c.Status(http.StatusNotFound)
	case err != nil:
		c.Status(http.StatusServiceUnavailable)
	case len(data) == 0:
		c.Status(http.StatusNotFound)
	default:
		c.Data(http.StatusOK, http.DetectContentType(data), data)
	}
}

func brandingUpload(c *gin.Context, field string, limit int64, maxDim int) ([]byte, error) {
	files := c.Request.MultipartForm.File[field]
	if len(files) == 0 {
		return nil, nil
	}
	if len(files) != 1 || files[0].Size > limit {
		return nil, invalid
	}
	file, err := files[0].Open()
	if err != nil {
		return nil, err
	}
	defer file.Close()
	data, err := io.ReadAll(io.LimitReader(file, limit+1))
	if err != nil {
		return nil, err
	}
	config, format, err := image.DecodeConfig(bytes.NewReader(data))
	if err != nil || (format != "png" && format != "jpeg") || len(data) > int(limit) || config.Width < 1 || config.Height < 1 || config.Width > maxDim || config.Height > maxDim {
		return nil, invalid
	}
	if _, _, err := image.Decode(bytes.NewReader(data)); err != nil {
		return nil, invalid
	}
	return data, nil
}

func (s service) updateBranding(c *gin.Context, a actor) {
	if err := c.Request.ParseMultipartForm(logoLimit + faviconLimit + loginBgLimit); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Unggahan melebihi batas ukuran atau format formulir tidak valid."})
		return
	}
	defer c.Request.MultipartForm.RemoveAll()
	systemName := strings.TrimSpace(c.PostForm("systemName"))
	websiteName := strings.TrimSpace(c.PostForm("websiteName"))
	for _, name := range []string{systemName, websiteName} {
		if name == "" || !utf8.ValidString(name) || utf8.RuneCountInString(name) > 120 {
			c.JSON(http.StatusBadRequest, gin.H{"message": "Nama sistem dan nama website wajib diisi, maksimal 120 karakter."})
			return
		}
	}
	logo, logoErr := brandingUpload(c, "logo", logoLimit, 2048)
	favicon, faviconErr := brandingUpload(c, "favicon", faviconLimit, 2048)
	loginBg, loginBgErr := brandingUpload(c, "loginBg", loginBgLimit, 4096)
	if logoErr != nil || faviconErr != nil || loginBgErr != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Gunakan gambar PNG atau JPEG (logo/favicon maks. 2048px, background login maks. 4096px / 10 MB)."})
		return
	}
	resetLogo := c.PostForm("resetLogo") == "on"
	resetFavicon := c.PostForm("resetFavicon") == "on"
	resetLoginBg := c.PostForm("resetLoginBg") == "on"

	s.change(c, a, "system.branding.update", func(ctx context.Context, tx *sql.Tx) (int64, error) {
		_, err := tx.ExecContext(ctx, `INSERT INTO site_branding (id, system_name, website_name, logo, favicon, login_bg, revision)
			VALUES (1, ?, ?, ?, ?, ?, UUID())
			ON DUPLICATE KEY UPDATE system_name=VALUES(system_name), website_name=VALUES(website_name),
			logo=CASE WHEN ? THEN NULL ELSE COALESCE(VALUES(logo), logo) END,
			favicon=CASE WHEN ? THEN NULL ELSE COALESCE(VALUES(favicon), favicon) END,
			login_bg=CASE WHEN ? THEN NULL ELSE COALESCE(VALUES(login_bg), login_bg) END, revision=VALUES(revision)`,
			systemName, websiteName, logo, favicon, loginBg, resetLogo && logo == nil, resetFavicon && favicon == nil, resetLoginBg && loginBg == nil)
		return 1, err
	})
}
