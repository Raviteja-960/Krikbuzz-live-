from app.models import Match
from app.services.cricket_engine import (
    DeliveryOutcome,
    apply_delivery,
    compute_run_rate,
    format_overs,
)


def test_overs_and_run_rate_helpers():
    assert format_overs(0) == "0.0"
    assert format_overs(1) == "0.1"
    assert format_overs(5) == "0.5"
    assert format_overs(6) == "1.0"
    assert format_overs(11) == "1.5"
    assert compute_run_rate(0, 0) == 0.0
    assert compute_run_rate(12, 6) == 12.0
    assert compute_run_rate(10, 4) == 15.0


def test_scoring_all_delivery_types_and_over_completion(test_db_session):
    TestingSessionLocal, _ = test_db_session
    with TestingSessionLocal() as db:
        # Ball 1: Dot ball (0)
        r1 = apply_delivery(db, "demo", DeliveryOutcome(runs_batter=0))
        assert r1.ball_event.seq == 1
        assert r1.ball_event.score_runs == 0
        assert r1.ball_event.score_legal_balls == 1
        assert r1.ball_event.score_overs == "0.1"

        # Ball 2: Single (1)
        r2 = apply_delivery(db, "demo", DeliveryOutcome(runs_batter=1))
        assert r2.ball_event.seq == 2
        assert r2.ball_event.score_runs == 1
        assert r2.ball_event.score_overs == "0.2"

        # Ball 3: Double (2)
        r3 = apply_delivery(db, "demo", DeliveryOutcome(runs_batter=2))
        assert r3.ball_event.score_runs == 3
        assert r3.ball_event.score_overs == "0.3"

        # Illegal delivery: Wide (does NOT increment legal balls)
        r_wide = apply_delivery(db, "demo", DeliveryOutcome(extra_type="wide", extra_runs=1))
        assert r_wide.ball_event.seq == 4
        assert r_wide.ball_event.is_legal is False
        assert r_wide.ball_event.score_runs == 4
        assert r_wide.ball_event.score_legal_balls == 3
        assert r_wide.ball_event.score_overs == "0.3"

        # Ball 4 (legal): Four (4)
        r4 = apply_delivery(db, "demo", DeliveryOutcome(runs_batter=4))
        assert r4.ball_event.score_runs == 8
        assert r4.ball_event.score_overs == "0.4"

        # Illegal delivery: No-ball + Six! (7 runs, legal balls stay at 4)
        r_nb = apply_delivery(db, "demo", DeliveryOutcome(runs_batter=6, extra_type="noball", extra_runs=1))
        assert r_nb.ball_event.is_legal is False
        assert r_nb.ball_event.total_runs == 7
        assert r_nb.ball_event.score_runs == 15
        assert r_nb.ball_event.score_legal_balls == 4
        assert r_nb.ball_event.score_overs == "0.4"

        # Ball 5 (legal): Six (6)
        r5 = apply_delivery(db, "demo", DeliveryOutcome(runs_batter=6))
        assert r5.ball_event.score_runs == 21
        assert r5.ball_event.score_overs == "0.5"
        assert r5.completed_over is None

        # Ball 6 (legal): Wicket -> completes Over 1!
        r6 = apply_delivery(db, "demo", DeliveryOutcome(runs_batter=0, is_wicket=True, wicket_type="bowled"))
        assert r6.ball_event.is_wicket is True
        assert r6.ball_event.score_wickets == 1
        assert r6.ball_event.score_legal_balls == 6
        assert r6.ball_event.score_overs == "1.0"
        assert r6.ball_event.score_run_rate == 21.0
        assert r6.completed_over == (1, 1, 1)


def test_demo_match_loops_with_increasing_seq(test_db_session):
    TestingSessionLocal, _ = test_db_session
    with TestingSessionLocal() as db:
        match = db.get(Match, "demo")
        match.max_overs = 1
        db.commit()

        seqs = []
        # 6 legal balls for innings 1, 6 legal balls for innings 2 (keep runs=0 so chase doesn't finish early), then 1 more ball into cycle 2
        for _ in range(13):
            res = apply_delivery(db, "demo", DeliveryOutcome(runs_batter=0))
            seqs.append(res.ball_event.seq)

        assert seqs == list(range(1, 14))
        match = db.get(Match, "demo")
        assert match.current_cycle == 2
        assert match.current_innings == 1
        assert match.status == "live"
