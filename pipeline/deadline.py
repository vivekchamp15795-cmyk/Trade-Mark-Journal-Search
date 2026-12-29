"""The one place that decides when a journal's opposition window closes.

Rule: four calendar months from the journal's date of publication (Trade Marks
Act 1999 s.21(1), Trade Marks Rules 2017 r.42). A journal stays on the site
through the whole of its last day, Indian time, and for GRACE_DAYS more, because a
last date on a Registry holiday may move to the next working day. Then it is deleted.
The extra days never change the last date that is shown.
"""
import calendar
import os
from datetime import date, datetime, timedelta, timezone

IST = timezone(timedelta(hours=5, minutes=30))
WINDOW_MONTHS = 4
GRACE_DAYS = 3


def grace_days() -> int:
    """Extra days to keep a journal after its last date. The environment can override it."""
    return max(0, int(os.environ.get("GRACE_DAYS") or GRACE_DAYS))


def today_ist() -> date:
    return datetime.now(IST).date()


def add_months(d: date, months: int) -> date:
    y, m = divmod(d.month - 1 + months, 12)
    year, month = d.year + y, m + 1
    return date(year, month, min(d.day, calendar.monthrange(year, month)[1]))


def oppose_by(published: date) -> date:
    return add_months(published, WINDOW_MONTHS)


def last_day_kept(published: date) -> date:
    return oppose_by(published) + timedelta(days=grace_days())


def is_open(published: date, today: date) -> bool:
    return published <= today <= last_day_kept(published)
