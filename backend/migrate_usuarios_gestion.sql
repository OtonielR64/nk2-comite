-- Gestion de usuarios y cambio obligatorio de clave
-- Estado verificado en produccion (2026-12-04, SHOW COLUMNS FROM usuarios):
--   * la columna must_change_password YA EXISTE (tinyint(1) NOT NULL DEFAULT 0)
--   * rol YA ES enum('superadmin','admin','visor','residente')
-- Por eso NO hay que ejecutar ningun ALTER TABLE. No volver a ejecutar un MODIFY de rol
-- sin incluir 'residente': lo quitaria de la lista.

-- Unico paso pendiente: nombrar al superadmin (el unico que ve la pantalla "Usuarios")
UPDATE `usuarios` SET `rol` = 'superadmin' WHERE `username` = 'OtonielR';

-- Verificacion
SELECT id, username, rol, activo, must_change_password FROM usuarios ORDER BY id;
