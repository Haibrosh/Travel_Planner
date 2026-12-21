"""Runner cho backend/scripts/seed_demo_trips.sql (đọc cấu hình DB từ .env)."""
import pathlib
import sys
import psycopg2

ROOT_DIR = pathlib.Path(__file__).resolve().parents[2]
ENV_FILE = ROOT_DIR / ".env"
SQL_FILE = pathlib.Path(__file__).resolve().parent / "seed_demo_trips.sql"


def load_env(path: pathlib.Path) -> dict[str, str]:
    env: dict[str, str] = {}
    if not path.exists():
        raise FileNotFoundError(f"Không tìm thấy file .env tại {path}")
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            k, v = line.split("=", 1)
            env[k.strip()] = v.strip().strip('"').strip("'")
    return env


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    env = load_env(ENV_FILE)
    sql = SQL_FILE.read_text(encoding="utf-8")

    conn = psycopg2.connect(
        host=env["DB_HOST"],
        port=env["DB_PORT"],
        dbname=env["DB_NAME"],
        user=env["DB_USER"],
        password=env["DB_PASS"],
        sslmode="require",
    )
    try:
        with conn.cursor() as cur:
            cur.execute(sql)
        conn.commit()
        print("Seed thành công:", SQL_FILE.name)
    finally:
        conn.close()


if __name__ == "__main__":
    main()
