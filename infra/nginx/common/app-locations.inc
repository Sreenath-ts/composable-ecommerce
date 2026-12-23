root /usr/share/nginx/html;
server_tokens off;

gzip on;
gzip_comp_level 5;
gzip_min_length 1024;
gzip_types text/css application/javascript application/json image/svg+xml;

location = /healthz {
    access_log off;
    default_type text/plain;
    return 200 "ok\n";
}

location /api/ {
    proxy_pass http://gateway;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Request-Id $request_id;
}

location /socket.io/ {
    proxy_pass http://realtime;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection $connection_upgrade;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_connect_timeout 3s;
    proxy_next_upstream error timeout;
    proxy_read_timeout 3600s;
    proxy_send_timeout 3600s;
}

location ~ "^/remotes/[^/]+/remoteEntry\.js$" {
    add_header Cache-Control "no-cache" always;
    try_files $uri =404;
}

location ~ "\.[0-9a-f]{8}\.(js|css)$" {
    add_header Cache-Control "public, max-age=31536000, immutable" always;
    try_files $uri =404;
}

location /remotes/ {
    add_header Cache-Control "no-cache" always;
    try_files $uri =404;
}

location / {
    add_header Cache-Control "no-cache" always;
    try_files $uri $uri/ /index.html;
}
