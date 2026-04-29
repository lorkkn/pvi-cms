<?php
header('Content-Type: application/json; charset=utf-8');


require_once 'db.php';

try {
    $method = $_SERVER['REQUEST_METHOD'];
    
    if ($method === 'GET') {
        
        $stmt = $pdo->query("SELECT * FROM students");
        $dbStudents = $stmt->fetchAll();

        $students = [];
        foreach ($dbStudents as $row) {
            
            $dateParts = explode('-', $row['birthday']);
            $formattedDate = "{$dateParts[2]}.{$dateParts[1]}.{$dateParts[0]}";

            
            $isOnline = false;
            if (!empty($row['last_seen'])) {
                $lastSeen = new DateTime($row['last_seen']);
                $now = new DateTime();
                $diff = $now->getTimestamp() - $lastSeen->getTimestamp();
                $isOnline = $diff < 15; // онлайн якщо heartbeat був менше 15 секунд тому
            }

            $students[] = [
                "id" => (string)$row['id'],
                "group" => $row['group_name'],
                "firstName" => $row['first_name'],
                "lastName" => $row['last_name'],
                "gender" => $row['gender'],
                "birthday" => $row['birthday'],
                "formattedDate" => $formattedDate,
                "isOnline" => $isOnline,
            ];
        }

        echo json_encode(["status" => true, "error" => null, "data" => $students]);
        exit;
    }

    
    if ($method === 'POST' || $method === 'PUT') {
        
        $rawInput = file_get_contents('php://input');
        $inputData = json_decode($rawInput, true) ?: $_POST;

        $group = $inputData['group'] ?? '';
        $firstName = $inputData['firstName'] ?? '';
        $lastName = $inputData['lastName'] ?? '';
        $gender = $inputData['gender'] ?? '';
        $birthday = $inputData['birthday'] ?? '';

        
        if (empty($group) || empty($firstName) || empty($lastName) || empty($gender) || empty($birthday)) {
            throw new Exception("Всі поля обов'язкові для заповнення", 101);
        }
        if (!preg_match("/^[A-Za-zА-Яа-яІіЇїЄєҐґ'\-\s]+$/u", $firstName) || !preg_match("/^[A-Za-zА-Яа-яІіЇїЄєҐґ'\-\s]+$/u", $lastName)) {
            throw new Exception("Некоректний формат імені", 102);
        }
        $allowedGroups = ['PZ-21', 'PZ-22', 'PZ-23'];
        if (!in_array($group, $allowedGroups)) {
            throw new Exception("Недопустима група: $group", 107);
        }
        if (!in_array($gender, ['M', 'F'])) {
            throw new Exception("Недопустима стать: $gender", 108);
        }
        $dateObj = DateTime::createFromFormat('Y-m-d', $birthday);
        if (!$dateObj || $dateObj->format('Y-m-d') !== $birthday) {
            throw new Exception("Некоректний формат дати. Використовуйте YYYY-MM-DD", 109);
        }
        $today = new DateTime();
        $age = $today->diff($dateObj)->y;
        if ($age < 10 || $age > 100) {
            throw new Exception("Некоректний вік студента. Вік має бути від 10 до 100 років.", 110);
        }

        
        if ($method === 'PUT') {
            $idToUpdate = $_GET['id'] ?? '';
            if (empty($idToUpdate)) throw new Exception("Не вказано ID для оновлення", 105);

            
            $checkStmt = $pdo->prepare("SELECT id FROM students WHERE id=?");
            $checkStmt->execute([$idToUpdate]);
            
            
            if ($checkStmt->rowCount() === 0) {
                throw new Exception("Студента з таким ID не знайдено в базі даних", 106);
            }

            
            $sql = "UPDATE students SET group_name=?, first_name=?, last_name=?, gender=?, birthday=? WHERE id=?";
            $stmt = $pdo->prepare($sql);
            $stmt->execute([$group, $firstName, $lastName, $gender, $birthday, $idToUpdate]);

            $finalId = $idToUpdate;

        } else { 
            
            $sql = "INSERT INTO students (group_name, first_name, last_name, gender, birthday) VALUES (?, ?, ?, ?, ?)";
            $stmt = $pdo->prepare($sql);
            $stmt->execute([$group, $firstName, $lastName, $gender, $birthday]);
            
            
            $finalId = $pdo->lastInsertId(); 
        }

        echo json_encode(["status" => true, "error" => null, "id" => (string)$finalId]);
        exit;
    }

    
    if ($method === 'DELETE') {
        $idToDelete = $_GET['id'] ?? '';
        if (empty($idToDelete)) throw new Exception("Не вказано ID для видалення", 104);

        
        $delStmt = $pdo->prepare("DELETE FROM students WHERE id=?");
        $delStmt->execute([$idToDelete]);

        
        if ($delStmt->rowCount() === 0) {
            throw new Exception("Помилка видалення: студента з таким ID не існує в базі", 104);
        }

        echo json_encode(["status" => true, "error" => null]);
        exit;
    }

    throw new Exception("Method Not Allowed", 405);

} catch (Throwable $e) {
    $errorCode = $e->getCode() ?: 400;
    $httpStatus = ($errorCode >= 400 && $errorCode < 600) ? $errorCode : 400;
    http_response_code($httpStatus);

    echo json_encode([
        "status" => false,
        "error" => [
            "code" => $errorCode,
            "message" => $e->getMessage()
        ]
    ]);

}