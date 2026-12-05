-- Gestion de usuarios y cambio obligatorio de clave
-- Ejecutar UNA vez en phpMyAdmin (base de datos de produccion), ANTES de publicar el codigo nuevo.
-- Paso 0 (revision, no cambia nada): SHOW COLUMNS FROM usuarios;
--   Si ya existe must_change_password o el ENUM ya incluye 'superadmin', omitir esa linea.

-- 1) Marca de cambio obligatorio de clave (los usuarios actuales quedan en 0: no se les pide nada)
ALTER TABLE `usuarios` ADD COLUMN `must_change_password` TINYINT(1) NOT NULL DEFAULT 0;

-- 2) Permitir el rol superadmin
ALTER TABLE `usuarios` MODIFY COLUMN `rol` ENUM('admin','superadmin','visor') NOT NULL DEFAULT 'visor';

-- 3) Nombrar al superadmin (el unico que ve la pantalla "Usuarios")
UPDATE `usuarios` SET `rol` = 'superadmin' WHERE `username` = 'OtonielR';

-- Verificacion
SELECT id, username, rol, activo, must_change_password FROM usuarios ORDER BY id;
