UPDATE reviewers r
JOIN (
 SELECT r0.institution_id,u.id AS user_id,MIN(r0.id) AS reviewer_id
 FROM reviewers r0
 JOIN users u ON u.email=r0.email AND u.is_active
 JOIN memberships m ON m.institution_id=r0.institution_id AND m.user_id=u.id AND m.is_active
 WHERE r0.is_active
 GROUP BY r0.institution_id,u.id
 HAVING COUNT(*)=1
) matched ON matched.institution_id=r.institution_id AND matched.reviewer_id=r.id
SET r.user_id=matched.user_id
WHERE r.user_id IS NULL;
