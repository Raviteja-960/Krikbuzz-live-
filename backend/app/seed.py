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

INDIA_PLAYERS = [
    ("Shubman Verma", "batsman", 1),
    ("Yashasvi Thakur", "batsman", 2),
    ("Virat Deshpande", "batsman", 3),
    ("Shreyas Nambiar", "batsman", 4),
    ("KL Chauhan", "wicket-keeper", 5),
    ("Hardik Rathore", "all-rounder", 6),
    ("Ravindra Jadeja Jr", "all-rounder", 7),
    ("Kuldeep Yadav Jr", "bowler", 8),
    ("Jasprit Reddy", "bowler", 9),
    ("Mohammed Siraj Jr", "bowler", 10),
    ("Arshdeep Sandhu", "bowler", 11),
]

AUSTRALIA_PLAYERS = [
    ("Travis Mitchell", "batsman", 1),
    ("Mitchell Marsh Jr", "all-rounder", 2),
    ("Steven Finch", "batsman", 3),
    ("Marnus Carey", "batsman", 4),
    ("Glenn Maxwell Jr", "all-rounder", 5),
    ("Josh Inglis Jr", "wicket-keeper", 6),
    ("Marcus Stoinis Jr", "all-rounder", 7),
    ("Pat Cummins Jr", "bowler", 8),
    ("Mitchell Starc Jr", "bowler", 9),
    ("Adam Zampa Jr", "bowler", 10),
    ("Josh Hazlewood Jr", "bowler", 11),
]

ENGLAND_PLAYERS = [
    ("Phil Salt Jr", "batsman", 1),
    ("Ben Duckett Jr", "batsman", 2),
    ("Joe Root Jr", "batsman", 3),
    ("Harry Brook Jr", "batsman", 4),
    ("Jos Buttler Jr", "wicket-keeper", 5),
    ("Liam Livingstone Jr", "all-rounder", 6),
    ("Sam Curran Jr", "all-rounder", 7),
    ("Adil Rashid Jr", "bowler", 8),
    ("Jofra Archer Jr", "bowler", 9),
    ("Mark Wood Jr", "bowler", 10),
    ("Reece Topley Jr", "bowler", 11),
]

SOUTH_AFRICA_PLAYERS = [
    ("Aiden Markram Jr", "batsman", 1),
    ("Tony de Zorzi Jr", "batsman", 2),
    ("Temba Bavuma Jr", "batsman", 3),
    ("Tristan Stubbs Jr", "batsman", 4),
    ("Heinrich Klaasen Jr", "wicket-keeper", 5),
    ("Marco Jansen Jr", "all-rounder", 6),
    ("Wiaan Mulder Jr", "all-rounder", 7),
    ("Keshav Maharaj Jr", "bowler", 8),
    ("Kagiso Rabada Jr", "bowler", 9),
    ("Anrich Nortje Jr", "bowler", 10),
    ("Lungi Ngidi Jr", "bowler", 11),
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


def seed_demo_fan_user(db: Session) -> User:
    """Create an intentionally public demo fan account for quick testing."""
    demo_email = "fan@krikbuzz.live"
    existing = db.scalar(select(User).where(User.email == demo_email))
    if existing:
        return existing

    fan = User(
        email=demo_email,
        name="Demo Fan",
        password_hash=hash_password("FanDemo@2026!"),
        role="fan",
    )
    db.add(fan)
    db.commit()
    db.refresh(fan)
    logger.info("Seeded public demo fan user %s", demo_email)
    return fan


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


def _ensure_match(
    db: Session,
    *,
    match_id: str,
    title: str,
    fmt: str,
    max_overs: int,
    team1: Team,
    team2: Team,
    venue: str,
) -> Match:
    match = db.get(Match, match_id)
    if not match:
        match = Match(
            id=match_id,
            title=title,
            format=fmt,
            max_overs=max_overs,
            team1_id=team1.id,
            team2_id=team2.id,
            status="live",
            is_simulated=True,
            current_cycle=1,
            current_innings=1,
            next_seq=1,
            venue=venue,
            simulator_running=True,
        )
        db.add(match)
        db.flush()
    else:
        # Keep format/venue metadata aligned if match already exists from an earlier seed
        if match.format == "T5" and match_id == "demo":
            match.format = fmt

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
    return match


def seed_demo_match(db: Session) -> Match:
    """
    Idempotently seed teams, rosters, and live simulated matches:
    - 'demo': National / IPL T20 showcase (always-live required contract match)
    - 'intl-t20': International T20I
    - 'intl-odi': One Day International (ODI)
    - 'intl-test': International Test Match
    """
    settings = get_settings()

    mum = _get_or_create_team(
        db, "Mumbai Strikers", "MUM", "#0284c7", "#0c4a6e", MUMBAI_PLAYERS
    )
    blr = _get_or_create_team(
        db, "Bengaluru Royals", "BLR", "#dc2626", "#7f1d1d", BENGALURU_PLAYERS
    )
    ind = _get_or_create_team(
        db, "India", "IND", "#1d4ed8", "#1e3a8a", INDIA_PLAYERS
    )
    aus = _get_or_create_team(
        db, "Australia", "AUS", "#eab308", "#854d0e", AUSTRALIA_PLAYERS
    )
    eng = _get_or_create_team(
        db, "England", "ENG", "#2563eb", "#172554", ENGLAND_PLAYERS
    )
    rsa = _get_or_create_team(
        db, "South Africa", "RSA", "#009270", "#064e3b", SOUTH_AFRICA_PLAYERS
    )

    demo_match = _ensure_match(
        db,
        match_id="demo",
        title="Mumbai Strikers vs Bengaluru Royals",
        fmt="IPL T20",
        max_overs=settings.demo_max_overs,
        team1=mum,
        team2=blr,
        venue="Wankhede Virtual Arena, Mumbai (IPL Sim)",
    )
    _ensure_match(
        db,
        match_id="intl-t20",
        title="India vs Australia",
        fmt="T20I",
        max_overs=20,
        team1=ind,
        team2=aus,
        venue="Chinnaswamy Virtual Arena, Bengaluru (T20I Sim)",
    )
    _ensure_match(
        db,
        match_id="intl-odi",
        title="India vs England",
        fmt="ODI",
        max_overs=50,
        team1=ind,
        team2=eng,
        venue="Narendra Modi Virtual Stadium, Ahmedabad (ODI Sim)",
    )
    _ensure_match(
        db,
        match_id="intl-test",
        title="India vs South Africa",
        fmt="TEST",
        max_overs=90,
        team1=ind,
        team2=rsa,
        venue="Eden Gardens Virtual Arena, Kolkata (Day 1 Test Sim)",
    )

    db.commit()
    db.refresh(demo_match)
    return demo_match


def seed_all(db: Session) -> None:
    seed_admin_user(db)
    seed_demo_fan_user(db)
    seed_demo_match(db)
