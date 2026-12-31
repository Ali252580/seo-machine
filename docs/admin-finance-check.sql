-- Read-only, after migration. For a pre-migration copy omit the reversal branch below and stop before receipt checks.
-- No inference from current balances or payment updated_at.
WITH funding AS (
  SELECT organization_id, sum(amount_credits) AS credits
  FROM billing_payments WHERE status = 'credited' GROUP BY organization_id
), spending AS (
  SELECT organization_id, sum(charged_credits) AS debits
  FROM (SELECT organization_id,charged_credits FROM billing_usage
        UNION ALL SELECT organization_id,amount_credits FROM billing_reversals) movements
  GROUP BY organization_id
)
SELECT o.id,
  CASE WHEN w.organization_id IS NULL THEN 'missing'
       WHEN w.opening_credits IS NULL THEN 'unknown'
       WHEN w.credit_balance = w.opening_credits + coalesce(f.credits,0) - coalesce(s.debits,0) THEN 'match'
       ELSE 'mismatch' END AS state,
  w.opening_credits, coalesce(f.credits,0) AS settled_credits,
  coalesce(s.debits,0) AS spent_credits, w.credit_balance
FROM organization o
LEFT JOIN billing_customer_status w ON w.organization_id=o.id
LEFT JOIN funding f ON f.organization_id=o.id
LEFT JOIN spending s ON s.organization_id=o.id
ORDER BY o.id;

SELECT provider,status,count(*) AS orders,sum(amount_credits) AS nominal_credits
FROM billing_payments GROUP BY provider,status ORDER BY provider,status;

-- After migration only. Unknown historical dates remain unclassified.
SELECT p.id,p.organization_id,
 CASE WHEN p.status='verified' THEN 'review_verified'
      WHEN p.settled_at IS NULL THEN 'legacy_unknown'
      WHEN s.payment_id IS NULL THEN 'missing_receipt'
      WHEN s.amount_credits<>p.amount_credits OR s.balance_after<>p.balance_after
        OR p.balance_after IS NULL OR p.settled_at<>s.settled_at OR s.organization_id<>p.organization_id
        THEN 'mismatch'
      ELSE 'match' END AS receipt_check
FROM billing_payments p LEFT JOIN billing_settlements s ON s.payment_id=p.id
WHERE p.status IN ('verified','credited') ORDER BY p.id;
