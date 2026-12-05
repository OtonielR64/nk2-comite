<?php
// v2026-08-27: duplicado check activo
require_once __DIR__ . '/config.php';

// â”€â”€ CORS â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origin === ALLOWED_ORIGIN || (defined('APP_ENV') && APP_ENV === 'dev')) {
    header('Access-Control-Allow-Origin: ' . ($origin ?: ALLOWED_ORIGIN));
} else {
    header('Access-Control-Allow-Origin: ' . ALLOWED_ORIGIN);
}
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');
header('Content-Type: application/json; charset=utf-8');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { http_response_code(204); exit; }

// â”€â”€ DB â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function db(): PDO {
    static $pdo = null;
    if ($pdo) return $pdo;
    $dsn = 'mysql:host=' . DB_HOST . ';dbname=' . DB_NAME . ';charset=' . DB_CHARSET;
    $pdo = new PDO($dsn, DB_USER, DB_PASS, [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES   => false,
    ]);
    return $pdo;
}

// â”€â”€ JWT â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function b64url(string $data): string {
    return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
}

function jwt_create(array $payload): string {
    $header  = b64url(json_encode(['alg' => 'HS256', 'typ' => 'JWT']));
    $payload = b64url(json_encode($payload));
    $sig     = b64url(hash_hmac('sha256', "$header.$payload", JWT_SECRET, true));
    return "$header.$payload.$sig";
}

function jwt_verify(string $token): ?array {
    $parts = explode('.', $token);
    if (count($parts) !== 3) return null;
    [$header, $payload, $sig] = $parts;
    $expected = b64url(hash_hmac('sha256', "$header.$payload", JWT_SECRET, true));
    if (!hash_equals($expected, $sig)) return null;
    $data = json_decode(base64_decode(strtr($payload, '-_', '+/')), true);
    if (!$data || $data['exp'] < time()) return null;
    return $data;
}

function auth_required(): array {
    $h = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
    if (!preg_match('/^Bearer\s+(.+)$/i', $h, $m)) {
        json_error('Token requerido', 401);
    }
    $payload = jwt_verify($m[1]);
    if (!$payload) json_error('Token invÃ¡lido o expirado', 401);
    return $payload;
}

function admin_required(): array {
    $p = auth_required();
    if (!in_array($p['rol'], ['admin', 'superadmin'], true)) json_error('Acceso denegado', 403);
    return $p;
}

function superadmin_required(): array {
    $p = auth_required();
    if ($p['rol'] !== 'superadmin') json_error('Acceso denegado', 403);
    return $p;
}

// â”€â”€ Helpers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function json_ok(mixed $data) {
    echo json_encode(['ok' => true, 'data' => $data], JSON_UNESCAPED_UNICODE);
    exit;
}

function json_error(string $msg, int $code = 400) {
    http_response_code($code);
    echo json_encode(['ok' => false, 'error' => $msg], JSON_UNESCAPED_UNICODE);
    exit;
}

function body(): array {
    return json_decode(file_get_contents('php://input'), true) ?? [];
}

// â”€â”€ Router â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
$method = $_SERVER['REQUEST_METHOD'];
$uri    = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$uri    = preg_replace('#^/api#', '', $uri);   // strip /api prefix
$uri    = rtrim($uri, '/') ?: '/';

try {
    match (true) {
        // Auth
        $uri === '/auth/login'  && $method === 'POST' => route_login(),
        $uri === '/auth/me'     && $method === 'GET'  => route_me(),
        $uri === '/auth/change-password' && $method === 'PUT' => route_change_password(),

        // Usuarios (solo superadmin)
        $uri === '/usuarios'    && $method === 'GET'    => route_get_usuarios(),
        $uri === '/usuarios'    && $method === 'POST'   => route_create_usuario(),
        $uri === '/usuarios'    && $method === 'PUT'    => route_update_usuario(),
        $uri === '/usuarios'    && $method === 'DELETE' => route_delete_usuario(),

        // Habitantes
        $uri === '/habitantes'  && $method === 'GET'    => route_get_habitantes(),
        $uri === '/habitantes'  && $method === 'POST'   => route_save_habitante(),
        $uri === '/habitantes'  && $method === 'DELETE' => route_delete_habitante(),
        $uri === '/habitantes/auth' && $method === 'POST' => route_residente_auth(),
        $uri === '/habitantes/data' && $method === 'GET'  => route_residente_data(),

        // Personal
        $uri === '/personal'    && $method === 'GET'    => route_get_personal(),
        $uri === '/personal'    && $method === 'POST'   => route_save_personal(),
        $uri === '/personal'    && $method === 'PUT'    => route_update_personal(),
        $uri === '/personal'    && $method === 'DELETE' => route_delete_personal(),

        // Ingresos
        $uri === '/ingresos'    && $method === 'GET'    => route_get_ingresos(),
        $uri === '/ingresos'    && $method === 'POST'   => route_save_ingreso(),
        $uri === '/ingresos'    && $method === 'PUT'    => route_update_ingreso(),
        $uri === '/ingresos'    && $method === 'DELETE' => route_delete_ingreso(),
        $uri === '/ingresos/next-recibo' && $method === 'GET' => route_next_recibo(),

        // Salidas
        $uri === '/salidas'     && $method === 'GET'    => route_get_salidas(),
        $uri === '/salidas'     && $method === 'POST'   => route_save_salida(),
        $uri === '/salidas'     && $method === 'PUT'    => route_update_salida(),
        $uri === '/salidas'     && $method === 'DELETE' => route_delete_salida(),
        $uri === '/salidas/next-registro' && $method === 'GET' => route_next_registro(),

        // Abonos
        $uri === '/abonos'      && $method === 'GET'  => route_get_abonos(),
        $uri === '/abonos'      && $method === 'POST' => route_save_abono(),

        // Totales
        $uri === '/totales'     && $method === 'GET' => route_totales(),

        default => json_error('Ruta no encontrada', 404),
    };
} catch (PDOException $e) {
    json_error('Error de base de datos: ' . $e->getMessage(), 500);
} catch (Throwable $e) {
    json_error('Error interno: ' . $e->getMessage(), 500);
}

// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// RUTAS â€” AUTH
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

function route_login() {
    $b = body();
    $username = trim($b['username'] ?? '');
    $password = $b['password'] ?? '';

    if (!$username || !$password) json_error('Usuario y contraseÃ±a requeridos');

    // Tolera que la columna must_change_password aun no exista (migracion pendiente)
    try {
        $stmt = db()->prepare('SELECT id, username, password, rol, must_change_password FROM usuarios WHERE username = ? AND activo = 1');
        $stmt->execute([$username]);
    } catch (PDOException $e) {
        $stmt = db()->prepare('SELECT id, username, password, rol, 0 AS must_change_password FROM usuarios WHERE username = ? AND activo = 1');
        $stmt->execute([$username]);
    }
    $user = $stmt->fetch();

    if (!$user || !password_verify($password, $user['password'])) {
        json_error('Credenciales incorrectas', 401);
    }

    $mustChange = (bool)$user['must_change_password'];
    $payload = [
        'sub' => $user['id'],
        'username' => $user['username'],
        'rol'  => $user['rol'],
        'iat'  => time(),
        'exp'  => time() + JWT_EXP,
    ];
    json_ok([
        'token'                => jwt_create($payload),
        'rol'                  => $user['rol'],
        'username'             => $user['username'],
        'must_change_password' => $mustChange,
    ]);
}

function route_me() {
    $p = auth_required();
    json_ok(['username' => $p['username'], 'rol' => $p['rol']]);
}

// Cambia la clave del usuario autenticado y quita la marca de cambio obligatorio
function route_change_password() {
    $p    = auth_required();
    $b    = body();
    $pass = $b['password'] ?? '';
    if (strlen($pass) < 6) json_error('La contrasena debe tener al menos 6 caracteres');
    // Los residentes usan interior+PIN y su "sub" es el interior, no un id de usuarios
    if (!in_array($p['rol'] ?? '', ['admin', 'superadmin', 'visor'], true)) json_error('Esta sesion no permite cambiar la contrasena', 403);
    $hash = password_hash($pass, PASSWORD_BCRYPT);
    try {
        db()->prepare('UPDATE usuarios SET password=?, must_change_password=0 WHERE id=?')->execute([$hash, (int)$p['sub']]);
    } catch (PDOException $e) {
        db()->prepare('UPDATE usuarios SET password=? WHERE id=?')->execute([$hash, (int)$p['sub']]);
    }
    json_ok(['mensaje' => 'Contrasena actualizada correctamente']);
}

// RUTAS - USUARIOS (solo superadmin)

function route_get_usuarios() {
    superadmin_required();
    json_ok(db()->query('SELECT id, username, rol, activo, must_change_password FROM usuarios ORDER BY id')->fetchAll());
}

function route_create_usuario() {
    superadmin_required();
    $b        = body();
    $username = trim($b['username'] ?? '');
    $password = $b['password'] ?? '';
    $rol      = $b['rol'] ?? 'visor';

    if (!$username) json_error('Nombre de usuario requerido');
    if (strlen($password) < 6) json_error('La contrasena temporal debe tener al menos 6 caracteres');
    if (!in_array($rol, ['admin', 'visor'], true)) json_error('Rol invalido');

    $chk = db()->prepare('SELECT id FROM usuarios WHERE username = ?');
    $chk->execute([$username]);
    if ($chk->fetch()) json_error('El usuario "' . $username . '" ya existe');

    db()->prepare('INSERT INTO usuarios (username, password, rol, activo, must_change_password) VALUES (?,?,?,1,1)')
        ->execute([$username, password_hash($password, PASSWORD_BCRYPT), $rol]);
    json_ok(['mensaje' => 'Usuario "' . $username . '" creado. Debe cambiar su contrasena al primer inicio de sesion.']);
}

function route_update_usuario() {
    $caller = superadmin_required();
    $b      = body();
    $id     = (int)($b['id'] ?? 0);
    if (!$id) json_error('ID requerido');

    $cur = db()->prepare('SELECT id, rol FROM usuarios WHERE id = ?');
    $cur->execute([$id]);
    $target = $cur->fetch();
    if (!$target) json_error('Usuario no encontrado');

    $esMio = $id === (int)$caller['sub'];
    if ($esMio && array_key_exists('activo', $b) && !(bool)$b['activo']) json_error('No puedes desactivar tu propia cuenta');

    $fields = [];
    $params = [];
    if (array_key_exists('rol', $b) && $b['rol'] !== $target['rol']) {
        if ($target['rol'] === 'superadmin') json_error('No se puede cambiar el rol de un superadmin');
        if (!in_array($b['rol'], ['admin', 'visor'], true)) json_error('Rol invalido');
        $fields[] = 'rol=?';    $params[] = $b['rol'];
    }
    if (array_key_exists('activo', $b)) {
        $fields[] = 'activo=?'; $params[] = (int)(bool)$b['activo'];
    }
    if (!empty($b['nueva_password'])) {
        if (strlen($b['nueva_password']) < 6) json_error('La contrasena temporal debe tener al menos 6 caracteres');
        $fields[] = 'password=?';             $params[] = password_hash($b['nueva_password'], PASSWORD_BCRYPT);
        $fields[] = 'must_change_password=1';
    }
    if (!$fields) json_error('Nada que actualizar');

    $params[] = $id;
    db()->prepare('UPDATE usuarios SET ' . implode(',', $fields) . ' WHERE id=?')->execute($params);
    json_ok(['mensaje' => 'Usuario actualizado correctamente']);
}

function route_delete_usuario() {
    $caller = superadmin_required();
    $b      = body();
    $id     = (int)($b['id'] ?? 0);
    if (!$id) json_error('ID requerido');
    if ($id === (int)$caller['sub']) json_error('No puedes eliminar tu propia cuenta');
    $stmt = db()->prepare('DELETE FROM usuarios WHERE id = ?');
    $stmt->execute([$id]);
    if ($stmt->rowCount() === 0) json_error('Usuario no encontrado');
    json_ok(['mensaje' => 'Usuario eliminado correctamente']);
}

// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// RUTAS â€” HABITANTES
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

function route_get_habitantes() {
    auth_required();
    $rows = db()->query('SELECT interior, nombre, (pin IS NOT NULL AND pin != "") AS hasPin FROM habitantes ORDER BY CAST(interior AS UNSIGNED) ASC, interior ASC')->fetchAll();
    json_ok($rows);
}

function route_save_habitante() {
    admin_required();
    $b       = body();
    $interior = trim($b['interior'] ?? '');
    $nombre   = trim($b['nombre']   ?? '');
    $pin      = trim($b['pin']      ?? '');
    $modo     = $b['modo']     ?? 'add';
    $oldInt   = trim($b['oldInterior'] ?? '');

    if (!$interior || !$nombre) json_error('Interior y nombre requeridos');

    $pdo = db();

    // Verificar duplicado
    $chk = $pdo->prepare('SELECT interior FROM habitantes WHERE interior = ?');
    $chk->execute([$interior]);
    if ($chk->fetch() && ($modo === 'add' || $interior !== $oldInt)) {
        json_error('El interior ' . $interior . ' ya estÃ¡ registrado');
    }

    if ($modo === 'add') {
        $pinHash = $pin ? password_hash($pin, PASSWORD_BCRYPT) : null;
        $pdo->prepare('INSERT INTO habitantes (interior, nombre, pin) VALUES (?, ?, ?)')->execute([$interior, $nombre, $pinHash]);
    } else {
        if ($pin) {
            $pdo->prepare('UPDATE habitantes SET interior=?, nombre=?, pin=? WHERE interior=?')
                ->execute([$interior, $nombre, password_hash($pin, PASSWORD_BCRYPT), $oldInt]);
        } else {
            $pdo->prepare('UPDATE habitantes SET interior=?, nombre=? WHERE interior=?')
                ->execute([$interior, $nombre, $oldInt]);
        }
    }
    json_ok(['mensaje' => 'Residente ' . $interior . ' ' . ($modo === 'add' ? 'agregado' : 'modificado') . ' correctamente']);
}

function route_delete_habitante() {
    admin_required();
    $b = body();
    $interior = trim($b['interior'] ?? '');
    if (!$interior) json_error('Interior requerido');
    $stmt = db()->prepare('DELETE FROM habitantes WHERE interior = ?');
    $stmt->execute([$interior]);
    if ($stmt->rowCount() === 0) json_error('Interior no encontrado');
    json_ok(['mensaje' => 'Interior ' . $interior . ' eliminado']);
}

function route_residente_auth() {
    $b        = body();
    $interior = strtoupper(trim($b['interior'] ?? ''));
    $pin      = $b['pin'] ?? '';

    if (!$interior || !$pin) json_error('Interior y PIN requeridos');

    $stmt = db()->prepare('SELECT interior, nombre, pin FROM habitantes WHERE UPPER(interior) = ?');
    $stmt->execute([$interior]);
    $row = $stmt->fetch();

    if (!$row) json_error('Interior ' . $interior . ' no encontrado');
    if (!$row['pin']) json_error('Este interior no tiene PIN asignado. Contacta al administrador');

    // Soporte de PINs migrados en texto plano (primer login los hashea)
    $pdo = db();
    if (!str_starts_with($row['pin'], '$2y$')) {
        // PIN en texto plano heredado del Excel
        if ($row['pin'] !== $pin) json_error('PIN incorrecto');
        // Hashear ahora
        $pdo->prepare('UPDATE habitantes SET pin=? WHERE interior=?')
            ->execute([password_hash($pin, PASSWORD_BCRYPT), $row['interior']]);
    } else {
        if (!password_verify($pin, $row['pin'])) json_error('PIN incorrecto');
    }

    $payload = [
        'sub'      => $row['interior'],
        'interior' => $row['interior'],
        'nombre'   => $row['nombre'],
        'rol'      => 'residente',
        'iat'      => time(),
        'exp'      => time() + JWT_EXP,
    ];
    json_ok(['token' => jwt_create($payload), 'interior' => $row['interior'], 'nombre' => $row['nombre']]);
}

function route_residente_data() {
    $p        = auth_required();
    $interior = strtoupper(trim($_GET['interior'] ?? $p['interior'] ?? ''));
    if (!$interior) json_error('Interior requerido');

    // Solo el propio residente o un admin puede ver los datos
    if ($p['rol'] === 'residente' && strtoupper($p['interior']) !== $interior) {
        json_error('Acceso denegado', 403);
    }

    $stmt = db()->prepare(
        'SELECT factura,fecha,interior,nombre,cod_admin,administrador,cod_concepto,concepto,
                vlr_admon,vlr_vehiculo,mes_pago,cantidad,total,observacion
         FROM bd_ingresos WHERE UPPER(interior)=? ORDER BY fecha DESC'
    );
    $stmt->execute([$interior]);
    json_ok($stmt->fetchAll());
}

// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// RUTAS â€” PERSONAL
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

function route_get_personal() {
    auth_required();
    json_ok(db()->query('SELECT id, nombre, cargo FROM personal ORDER BY id')->fetchAll());
}

function route_save_personal() {
    admin_required();
    $b      = body();
    $nombre = trim($b['nombre'] ?? '');
    $cargo  = trim($b['cargo']  ?? '');
    if (!$nombre || !$cargo) json_error('Nombre y cargo son requeridos');
    db()->prepare('INSERT INTO personal (nombre, cargo) VALUES (?, ?)')->execute([$nombre, $cargo]);
    $id = db()->lastInsertId();
    json_ok(['id' => (int)$id, 'nombre' => $nombre, 'cargo' => $cargo]);
}

function route_update_personal() {
    admin_required();
    $b      = body();
    $id     = (int)($b['id']     ?? 0);
    $nombre = trim($b['nombre']  ?? '');
    $cargo  = trim($b['cargo']   ?? '');
    if (!$id || !$nombre || !$cargo) json_error('id, nombre y cargo son requeridos');
    $stmt = db()->prepare('UPDATE personal SET nombre=?, cargo=? WHERE id=?');
    $stmt->execute([$nombre, $cargo, $id]);
    if ($stmt->rowCount() === 0) json_error('Registro no encontrado');
    json_ok(['id' => $id, 'nombre' => $nombre, 'cargo' => $cargo]);
}

function route_delete_personal() {
    admin_required();
    $b  = body();
    $id = (int)($b['id'] ?? 0);
    if (!$id) json_error('id requerido');
    $stmt = db()->prepare('DELETE FROM personal WHERE id=?');
    $stmt->execute([$id]);
    if ($stmt->rowCount() === 0) json_error('Registro no encontrado');
    json_ok(['mensaje' => 'Administrador eliminado']);
}

// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// RUTAS â€” INGRESOS
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

function route_get_ingresos() {
    auth_required();
    json_ok(db()->query(
        'SELECT id,factura,fecha,interior,nombre,cod_admin,administrador,
                cod_concepto,concepto,vlr_admon,vlr_vehiculo,mes_pago,cantidad,total,observacion
         FROM bd_ingresos ORDER BY factura DESC'
    )->fetchAll());
}

function route_save_ingreso() {
    admin_required();
    $b = body();
    $chk = db()->prepare('SELECT id FROM bd_ingresos WHERE factura = ?');
    $chk->execute([(int)$b['factura']]);
    if ($chk->fetch()) json_error('DUPLICADO: El recibo ' . (int)$b['factura'] . ' ya existe en BD. Ajusta el N° Recibo. [v3]');
    db()->prepare(
        'INSERT INTO bd_ingresos (factura,fecha,interior,nombre,cod_admin,administrador,
         cod_concepto,concepto,vlr_admon,vlr_vehiculo,mes_pago,cantidad,total,observacion)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)'
    )->execute([
        $b['factura'], $b['fecha'], $b['interior'], $b['nombre'],
        $b['cod_admin'] ?: null, $b['administrador'] ?? '',
        $b['cod_concepto'], $b['concepto'],
        (float)($b['vlr_admon']    ?? 0),
        (float)($b['vlr_vehiculo'] ?? 0),
        $b['mes_pago'],
        (int)($b['cantidad'] ?? 1),
        (float)($b['total'] ?? 0),
        $b['observacion'] ?? '',
    ]);
    json_ok(['mensaje' => 'Ingreso guardado correctamente']);
}

function route_update_ingreso() {
    admin_required();
    $b = body();
    if (!isset($b['id'])) json_error('ID requerido');
    // Solo valida duplicado si el N° de recibo cambia (puede haber duplicados historicos en otros registros)
    $cur = db()->prepare('SELECT factura FROM bd_ingresos WHERE id = ?');
    $cur->execute([(int)$b['id']]);
    $actual = $cur->fetch();
    if ($actual && (int)$actual['factura'] !== (int)$b['factura']) {
        $chk = db()->prepare('SELECT id FROM bd_ingresos WHERE factura = ? AND id <> ?');
        $chk->execute([(int)$b['factura'], (int)$b['id']]);
        if ($chk->fetch()) json_error('DUPLICADO: El recibo ' . (int)$b['factura'] . ' ya existe en BD. Usa otro N° Recibo.');
    }
    db()->prepare(
        'UPDATE bd_ingresos SET factura=?,fecha=?,interior=?,nombre=?,cod_admin=?,administrador=?,
         cod_concepto=?,concepto=?,vlr_admon=?,vlr_vehiculo=?,mes_pago=?,cantidad=?,total=?,observacion=?
         WHERE id=?'
    )->execute([
        $b['factura'], $b['fecha'], $b['interior'], $b['nombre'],
        $b['cod_admin'] ?: null, $b['administrador'] ?? '',
        $b['cod_concepto'], $b['concepto'],
        (float)($b['vlr_admon']    ?? 0),
        (float)($b['vlr_vehiculo'] ?? 0),
        $b['mes_pago'],
        (int)($b['cantidad'] ?? 1),
        (float)($b['total'] ?? 0),
        $b['observacion'] ?? '',
        (int)$b['id'],
    ]);
    json_ok(['mensaje' => 'Ingreso actualizado correctamente']);
}

function route_delete_ingreso() {
    admin_required();
    $b = body();
    if (!isset($b['id'])) json_error('ID requerido');
    db()->prepare('DELETE FROM bd_ingresos WHERE id=?')->execute([(int)$b['id']]);
    json_ok(['mensaje' => 'Ingreso eliminado correctamente']);
}

function route_next_recibo() {
    auth_required();
    $row = db()->query('SELECT MAX(factura) AS max_f FROM bd_ingresos')->fetch();
    json_ok(['next' => ($row['max_f'] ?? 10814) + 1]);
}

// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// RUTAS â€” SALIDAS
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

function route_get_salidas() {
    auth_required();
    json_ok(db()->query(
        'SELECT id,cod_registro,fecha,cod_admin,administrador,
                cod_concepto,concepto,vlr_total,abono,saldo,observacion
         FROM bd_salidas ORDER BY CAST(REPLACE(cod_registro, "NK-", "") AS UNSIGNED) DESC'
    )->fetchAll());
}

function route_save_salida() {
    admin_required();
    $b      = body();
    $total  = (float)($b['vlr_total'] ?? 0);
    $abono  = (float)($b['abono']     ?? 0);
    $chk = db()->prepare('SELECT id FROM bd_salidas WHERE cod_registro = ?');
    $chk->execute([$b['cod_registro']]);
    if ($chk->fetch()) json_error('DUPLICADO: El registro ' . $b['cod_registro'] . ' ya existe en BD. Ajusta el N° de registro.');
    db()->prepare(
        'INSERT INTO bd_salidas (cod_registro,fecha,cod_admin,administrador,
         cod_concepto,concepto,vlr_total,abono,saldo,observacion)
         VALUES (?,?,?,?,?,?,?,?,?,?)'
    )->execute([
        $b['cod_registro'], $b['fecha'],
        $b['cod_admin'] ?: null, $b['administrador'] ?? '',
        $b['cod_concepto'], $b['concepto'],
        $total, $abono, $total - $abono,
        $b['observacion'] ?? '',
    ]);
    json_ok(['mensaje' => 'Salida guardada correctamente']);
}

function route_update_salida() {
    admin_required();
    $b     = body();
    if (!isset($b['id'])) json_error('ID requerido');
    $total = (float)($b['vlr_total'] ?? 0);
    $abono = (float)($b['abono']     ?? 0);
    $chk = db()->prepare('SELECT id FROM bd_salidas WHERE cod_registro = ? AND id <> ?');
    $chk->execute([$b['cod_registro'], (int)$b['id']]);
    if ($chk->fetch()) json_error('DUPLICADO: El registro ' . $b['cod_registro'] . ' ya existe en BD. Usa otro N° de registro.');
    db()->prepare(
        'UPDATE bd_salidas SET cod_registro=?,fecha=?,cod_admin=?,administrador=?,
         cod_concepto=?,concepto=?,vlr_total=?,abono=?,saldo=?,observacion=?
         WHERE id=?'
    )->execute([
        $b['cod_registro'], $b['fecha'],
        $b['cod_admin'] ?: null, $b['administrador'] ?? '',
        $b['cod_concepto'], $b['concepto'],
        $total, $abono, $total - $abono,
        $b['observacion'] ?? '',
        (int)$b['id'],
    ]);
    json_ok(['mensaje' => 'Salida actualizada correctamente']);
}

function route_delete_salida() {
    admin_required();
    $b = body();
    if (!isset($b['id'])) json_error('ID requerido');
    db()->prepare('DELETE FROM bd_salidas WHERE id=?')->execute([(int)$b['id']]);
    json_ok(['mensaje' => 'Salida eliminada correctamente']);
}

function route_next_registro() {
    auth_required();
    $row = db()->query("SELECT MAX(CAST(REPLACE(cod_registro,'NK-','') AS UNSIGNED)) AS max_n FROM bd_salidas WHERE cod_registro LIKE 'NK-%'")->fetch();
    $n   = ($row['max_n'] ?? 37) + 1;
    json_ok(['next' => 'NK-' . $n]);
}

// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// RUTAS â€” ABONOS
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

function route_get_abonos() {
    auth_required();
    $cod  = $_GET['cod_registro'] ?? '';
    if ($cod) {
        $stmt = db()->prepare('SELECT * FROM bd_abonos WHERE cod_registro=? ORDER BY fecha DESC');
        $stmt->execute([$cod]);
    } else {
        $stmt = db()->query('SELECT * FROM bd_abonos ORDER BY fecha DESC');
    }
    json_ok($stmt->fetchAll());
}

function route_save_abono() {
    admin_required();
    $b   = body();
    $cod = trim($b['cod_registro'] ?? '');
    if (!$cod) json_error('cod_registro requerido');

    $pdo = db();

    // Leer salida correspondiente
    $stmt = $pdo->prepare('SELECT id, vlr_total, abono FROM bd_salidas WHERE cod_registro=?');
    $stmt->execute([$cod]);
    $salida = $stmt->fetch();
    if (!$salida) json_error('No se encontrÃ³ el registro "' . $cod . '" en salidas');

    $vlrTotal       = (float)$salida['vlr_total'];
    $abonoActual    = (float)$salida['abono'];
    $nuevoAbono     = (float)($b['vlr_abono'] ?? 0);
    $totalAbonado   = $abonoActual + $nuevoAbono;
    $nuevoSaldo     = max(0, $vlrTotal - $totalAbonado);

    // Actualizar salida
    $pdo->prepare('UPDATE bd_salidas SET abono=?, saldo=? WHERE id=?')
        ->execute([$totalAbonado, $nuevoSaldo, $salida['id']]);

    // Registrar abono
    $pdo->prepare(
        'INSERT INTO bd_abonos (cod_registro,fecha,administrador,concepto,vlr_total_obra,vlr_abono,saldo,observacion)
         VALUES (?,?,?,?,?,?,?,?)'
    )->execute([
        $cod, $b['fecha'], $b['administrador'] ?? '',
        $b['concepto'] ?? '', $vlrTotal, $nuevoAbono, $nuevoSaldo,
        $b['observacion'] ?? '',
    ]);

    json_ok(['mensaje' => 'Abono registrado. Saldo pendiente: ' . number_format($nuevoSaldo, 0, ',', '.')]);
}

// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// RUTAS â€” TOTALES
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

function route_totales() {
    auth_required();
    $BASE_INGRESOS = 3637452.26;

    $ing = db()->query('SELECT COALESCE(SUM(total),0) AS t FROM bd_ingresos')->fetch()['t'];
    $sal = db()->query('SELECT COALESCE(SUM(vlr_total),0) AS t, COALESCE(SUM(saldo),0) AS s FROM bd_salidas')->fetch();

    json_ok([
        'base'          => $BASE_INGRESOS,
        'totalIngresos' => (float)$ing,
        'totalSalidas'  => (float)$sal['t'],
        'saldo'         => $BASE_INGRESOS + (float)$ing - (float)$sal['s'],
    ]);
}

