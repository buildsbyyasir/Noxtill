CREATE TRIGGER `platform_audit_logs_no_update` BEFORE UPDATE ON `platform_audit_logs` FOR EACH ROW
BEGIN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'platform_audit_logs is append-only';
END;

CREATE TRIGGER `platform_audit_logs_no_delete` BEFORE DELETE ON `platform_audit_logs` FOR EACH ROW
BEGIN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'platform_audit_logs is append-only';
END;
