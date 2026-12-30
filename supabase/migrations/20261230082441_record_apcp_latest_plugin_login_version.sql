-- APCP issue #26 | candidate only; apply named migration only after explicit approval.
-- No auth, profile, settings, release or license mutations. No client supplied user ID/time.
BEGIN;
CREATE SCHEMA apcp_telemetry_private;
REVOKE ALL ON SCHEMA apcp_telemetry_private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA apcp_telemetry_private TO authenticated;
CREATE TABLE apcp_telemetry_private.plugin_login_versions (
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 plugin_version text NOT NULL CHECK (plugin_version ~ '^[0-9]{1,4}(\.[0-9]{1,4}){2,3}$'),
 last_login_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(user_id)
);
ALTER TABLE apcp_telemetry_private.plugin_login_versions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE apcp_telemetry_private.plugin_login_versions FROM PUBLIC, anon, authenticated;
CREATE INDEX apcp_plugin_login_version_time_idx ON apcp_telemetry_private.plugin_login_versions(plugin_version,last_login_at DESC);
CREATE FUNCTION apcp_telemetry_private.record_plugin_login(p_version text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE account_id uuid := auth.uid();
BEGIN
 IF account_id IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='42501'; END IF;
 IF p_version IS NULL OR p_version !~ '^[0-9]{1,4}(\.[0-9]{1,4}){2,3}$' THEN RAISE EXCEPTION 'Invalid plugin version' USING ERRCODE='22023'; END IF;
 INSERT INTO apcp_telemetry_private.plugin_login_versions(user_id,plugin_version)
 VALUES(account_id,p_version)
 ON CONFLICT(user_id) DO UPDATE SET plugin_version=EXCLUDED.plugin_version,last_login_at=clock_timestamp();
END;
$$;
REVOKE ALL ON FUNCTION apcp_telemetry_private.record_plugin_login(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION apcp_telemetry_private.record_plugin_login(text) TO authenticated;
CREATE FUNCTION public.record_apcp_plugin_login_version(p_version text) RETURNS void
LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$
 SELECT apcp_telemetry_private.record_plugin_login(p_version);
$$;
REVOKE ALL ON FUNCTION public.record_apcp_plugin_login_version(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_apcp_plugin_login_version(text) TO authenticated;
COMMIT;