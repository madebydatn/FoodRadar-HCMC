
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS order_location_reports (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    cell_lat REAL NOT NULL,
    cell_lng REAL NOT NULL,
    accuracy_m REAL NOT NULL,
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_order_location_reports_cell
    ON order_location_reports(cell_lat, cell_lng);

CREATE INDEX IF NOT EXISTS idx_order_location_reports_user_created
    ON order_location_reports(user_id, created_at DESC);
