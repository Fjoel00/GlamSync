#!/bin/sh
set -e

TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
BACKUP_FILE="/backups/almeriabeauty_${TIMESTAMP}.sql.gz"

echo "[$(date)] Iniciando backup de PostgreSQL en ${BACKUP_FILE}..."
pg_dump -h "${PGHOST:-postgres}" -U "${PGUSER:-almeria}" -d "${PGDATABASE:-almeriabeauty_db}" --format=plain --no-owner --no-acl | gzip > "${BACKUP_FILE}"

echo "[$(date)] Backup finalizado exitosamente. Rotando backups mayores a ${BACKUP_RETENTION_DAYS:-30} días..."
find /backups -name "almeriabeauty_*.sql.gz" -type f -mtime +${BACKUP_RETENTION_DAYS:-30} -delete
echo "[$(date)] Limpieza completada."
