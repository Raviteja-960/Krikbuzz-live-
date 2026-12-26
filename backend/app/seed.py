from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.logging import logger
from app.core.security import hash_password
from app.models import Innings, Match, Player, Team, User


MUMBAI_PLAYERS = [
    ("Aarav Sharma", "batsman", 1),
    ("Rohan Kulkarni", "batsman", 2),
    ("Devansh Iyer", "batsman", 3),
    ("Vivaan Nair", "all-rounder", 4),
    ("Ishaan Deshmukh", "wicket-keeper", 5),
    ("Karthik Rao", "all-rounder", 6),
    ("Siddharth Verma", "all-rounder", 7),
    ("Pranav Menon", "bowler", 8),
    ("Arjun Malhotra", "bowler", 9),
    ("Harsh Patel", "bowler", 10),
    ("Vikram Joshi", "bowler", 11),
]

BENGALURU_PLAYERS = [
    ("Kabir Gill", "batsman", 1),
    ("Nikhil Gowda", "batsman", 2),
    ("Tanmay Raj", "batsman", 3),
    ("Aditya Hegde", "wicket-keeper", 4),
    ("Rishabh Shetty", "all-rounder", 5),
    ("Manav Bhat", "all-rounder", 6),
    ("Shreyas Kamath", "all-rounder", 7),
    ("Varun Prasanna", "bowler", 8),
    ("Deepak Krishna", "bowler", 9),
    ("Yashwanth Rao", "bowler", 10),
    ("Kiran Hegde", "bowler", 11),
]


def seed_admin_user(db: Session) -> User:
    """Create the seeded admin account from env settings if it does not exist."""
    settings = get_settings()
    email = settings.admin_email.strip().lower()
    existing = db.scalar(select(User).where(User.email == email))
    if existing:
        return existing

    admin = User(
        email=email,
        name=settings.admin_name.strip(),
        password_hash=hash_password(settings.admin_password),
        role="admin",
    )
    db.add(admin)
    db.commit()
    db.refresh(admin)
    logger.info("Seeded admin user %s", email)
    return admin


def _get_or_create_team(
    db: Session,
    name: str,
    short_name: str,
    primary_color: str,
    secondary_color: str,
    roster: list[tuple[str, str, int]],
) -> Team:
    team = db.scalar(select(Team).where(Team.name == name))
    if not team:
        team = Team(
            name=name,
            short_name=short_name,
            primary_color=primary_color,
            secondary_color=secondary_color,
        )
        db.add(team)
        db.flush()
        for player_name, role, order in roster:
            db.add(
                Player(
                    team_id=team.id,
                    name=player_name,
                    role=role,
                    batting_order=order,
                )
            )
    return team


def seed_demo_match(db: Session) -> Match:
    """Idempotently seed teams, rosters, the always-live 'demo' match, and its opening innings."""
    settings = get_settings()
    team1 = _get_or_create_team(
        db,
        name="Mumbai Strikers",
        short_name="MUM",
        primary_color="#10b981",
        secondary_color="#064e3b",
        roster=MUMBAI_PLAYERS,
    )
    team2 = _get_or_create_team(
        db,
        name="Bengaluru Royals",
        short_name="BLR",
        primary_color="#6366f1",
        secondary_color="#1e1b4b",
        roster=BENGALURU_PLAYERS,
    )

    match = db.get(Match, "demo")
    if not match:
        match = Match(
            id="demo",
            title="Mumbai Strikers vs Bengaluru Royals",
            format=f"T{settings.demo_max_overs}",
            max_overs=settings.demo_max_overs,
            team1_id=team1.id,
            team2_id=team2.id,
            status="live",
            is_simulated=True,
            current_cycle=1,
            current_innings=1,
            next_seq=1,
            venue="Krikbuzz Virtual Arena, Mumbai (Simulated)",
            simulator_running=True,
        )
        db.add(match)
        db.flush()

    innings = db.scalar(
        select(Innings).where(
            Innings.match_id == match.id,
            Innings.cycle_number == match.current_cycle,
            Innings.innings_number == match.current_innings,
        )
    )
    if not innings:
        batting_id = team1.id if match.current_innings == 1 else team2.id
        bowling_id = team2.id if match.current_innings == 1 else team1.id
        innings = Innings(
            match_id=match.id,
            cycle_number=match.current_cycle,
            innings_number=match.current_innings,
            batting_team_id=batting_id,
            bowling_team_id=bowling_id,
            bowler_index=7,
        )
        db.add(innings)

    db.commit()
    db.refresh(match)
    return match


def seed_all(db: Session) -> None:
    seed_admin_user(db)
    seed_demo_match(db)
