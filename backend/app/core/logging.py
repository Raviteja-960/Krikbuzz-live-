import logging
import sys


def setup_logging() -> logging.Logger:
    """Configure structured, readable application logs."""
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
        handlers=[logging.StreamHandler(sys.stdout)],
        force=True,
    )
    return logging.getLogger("krikbuzz")


logger = setup_logging()
