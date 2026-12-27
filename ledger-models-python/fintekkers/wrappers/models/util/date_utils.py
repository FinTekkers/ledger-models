from datetime import date, datetime
from zoneinfo import ZoneInfo
from fintekkers.models.util.local_date_pb2 import LocalDateProto

NEW_YORK = ZoneInfo("America/New_York")

def _new_york_midnight(day: date) -> datetime:
    # The moment a bare date stands for in request stamps (LM-712): midnight
    # in New York, whatever the host zone. New York midnight is never in a
    # DST gap.
    return datetime.combine(day, datetime.min.time(), tzinfo=NEW_YORK)

def today_proto():
    return get_date_proto(datetime.now())

def get_date_proto(input_date: 'str | datetime | date | None'):
    if input_date is None:
        return None

    if isinstance(input_date, str):
        input_date = datetime.strptime(input_date, '%Y-%m-%d')

    return LocalDateProto(year=input_date.year, month=input_date.month, day=input_date.day)

def get_date_from_proto(local_date_proto:LocalDateProto) -> datetime:
    return datetime(local_date_proto.year, local_date_proto.month, local_date_proto.day, 1, 1, 1, 1)

def get_date(input_date:str) -> datetime:
    if input_date is None:
        return None

    try:
        return datetime.strptime(input_date, '%Y-%m-%d')
    except ValueError:
        try:
            return datetime.strptime(input_date, '%m/%d/%y')
        except ValueError:
            return datetime.strptime(input_date, '%m/%d/%Y')

def get_date_as_dict(input_date:str) -> dict:
    date = get_date(input_date)
    return { 'year': date.year, 'month': date.month, 'day': date.day}