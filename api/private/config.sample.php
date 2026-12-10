<?php
// これを config.php にコピーして値を入れる（config.php は Git に入れない）
return [
    'db_host' => 'mysqlXXX.phy.lolipop.lan',
    'db_name' => 'LAA0000000-passquest',
    'db_user' => 'LAA0000000',
    'db_pass' => '',
    // Google ログインのクライアントID（アプリの VITE_GOOGLE_CLIENT_ID と同じ）
    'google_client_id' => '712442131388-qmj64628veci2i5u3erqn91k6gnrh0f0.apps.googleusercontent.com',
    'allowed_origins' => [
        'https://passquest-gray.vercel.app',
        'https://passquest.pkopko.jp',
        'http://localhost:5173',
        'http://localhost:4317',
    ],
    // /setup（テーブル作成）を呼ぶための鍵。長いランダム文字列にする
    'setup_key' => '',
    // IP アドレスをそのまま保存しないためのソルト
    'ip_salt' => '',
];
