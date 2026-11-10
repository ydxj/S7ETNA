-- Platform-wide hospital management is a separate permission held only by platform administrators.
INSERT INTO "permissions" ("code", "description")
  VALUES ('platform.hospital.manage', 'Create and edit hospitals platform-wide')
  ON CONFLICT ("code") DO NOTHING;
INSERT INTO "role_permissions" ("role", "permissionCode")
  SELECT 'PLATFORM_ADMIN', 'platform.hospital.manage'
  WHERE EXISTS (SELECT 1 FROM "roles" WHERE "role" = 'PLATFORM_ADMIN')
  ON CONFLICT DO NOTHING;
