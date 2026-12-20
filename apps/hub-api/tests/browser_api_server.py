"""Disposable local API server used by the Hub Web browser integration test."""

from __future__ import annotations

import os
import tempfile
import uuid
from pathlib import Path

from sqlalchemy import create_engine, event, text
from sqlalchemy.engine import make_url
from alembic import command
from alembic.config import Config

from commitverse_hub.config import Settings
from commitverse_hub.db.base import Base
from commitverse_hub.main import create_app


def main() -> None:
    """Run the test API against a temporary database on loopback."""
    origin = os.environ.get("HUB_BROWSER_TEST_ORIGIN")
    if not origin:
        raise RuntimeError("HUB_BROWSER_TEST_ORIGIN must be set for browser tests.")

    # The storage layer rejects symlinked path components. macOS exposes the
    # default temporary directory as /var/... even though /var is a symlink to
    # /private/var, so use the canonical system temp location when available.
    temporary_directory_root = Path("/private/tmp")
    temporary_directory_kwargs = (
        {"dir": str(temporary_directory_root)}
        if temporary_directory_root.is_dir()
        else {}
    )
    with tempfile.TemporaryDirectory(
        prefix="commitverse-hub-browser-", **temporary_directory_kwargs
    ) as directory:
        postgres = os.environ.get("HUB_BROWSER_TEST_POSTGRES")
        if postgres:
            url = make_url(postgres)
            if url.drivername != "postgresql+psycopg" or url.host != "localhost" or not str(
                url.query.get("host", "")
            ).startswith("/private/tmp/cvpg."):
                raise RuntimeError("Use a disposable local PostgreSQL test socket.")
            schema = "browser_" + uuid.uuid4().hex
            engine = create_engine(url, connect_args={"options": f"-c search_path={schema}"})
            with engine.begin() as connection:
                connection.execute(text(f'CREATE SCHEMA "{schema}"'))
                config = Config(str(Path(__file__).parents[1] / "alembic.ini"))
                config.attributes["connection"] = connection
                command.upgrade(config, "head")
        else:
            database_path = Path(directory) / "hub-browser.sqlite"
            engine = create_engine(
                f"sqlite:///{database_path}",
                connect_args={"check_same_thread": False},
            )

            @event.listens_for(engine, "connect")
            def enable_foreign_keys(dbapi_connection, _connection_record) -> None:
                cursor = dbapi_connection.cursor()
                cursor.execute("PRAGMA foreign_keys=ON")
                cursor.close()

            Base.metadata.create_all(engine)
        settings = Settings(
            environment="testing",
            database_url="postgresql+psycopg://browser-test@127.0.0.1/browser-test",
            csrf_allowed_origins=(origin,),
            repository_storage_root=Path(directory) / "repositories",
        )
        app = create_app(
            settings=settings,
            database_engine_factory=lambda _database_url: engine,
        )

        import uvicorn

        try:
            uvicorn.run(
                app,
                host="127.0.0.1",
                port=8001,
                log_level="warning",
                access_log=False,
            )
        finally:
            if postgres:
                with engine.begin() as connection:
                    connection.execute(text(f'DROP SCHEMA "{schema}" CASCADE'))
            engine.dispose()


if __name__ == "__main__":
    main()
