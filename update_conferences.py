"""
Conference tracker — manually maintained, no web scraping.
To add or update a conference: edit CONFERENCES below, then run:
    python update_conferences.py
Outputs conferences/data.json for the public website.
"""

import json
from datetime import date, datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit

OUTPUT_FILE = Path(__file__).resolve().parent / "conferences" / "data.json"

# Fields: name, full_name, organizer, category,
#         deadline (YYYY-MM-DD or null), notification (or null),
#         start (YYYY-MM-DD or null), end (YYYY-MM-DD or null),
#         location, url. Additional calls use tracks with their own dates and URLs.
# Use deadline_url for a separate call for papers and deadline_note for context.
CONFERENCES = [
    # ── 2026 ─────────────────────────────────────────────────────────────────
    {
        "name": "WCNC 2026",
        "full_name": "IEEE Wireless Communications and Networking Conference",
        "organizer": "IEEE", "category": "Communications",
        "deadline": "2025-09-14", "notification": None,
        "start": "2026-04-13", "end": "2026-04-16",
        "location": "Kuala Lumpur, Malaysia",
        "url": "https://wcnc2026.ieee-wcnc.org/",
    },
    {
        "name": "ICC 2026",
        "full_name": "IEEE International Conference on Communications",
        "organizer": "IEEE", "category": "Communications",
        "deadline": "2025-10-31", "notification": None,
        "start": "2026-05-24", "end": "2026-05-28",
        "location": "Glasgow, Scotland, UK",
        "url": "https://icc2026.ieee-icc.org/",
    },
    {
        "name": "ISIT 2026",
        "full_name": "IEEE International Symposium on Information Theory",
        "organizer": "IEEE", "category": "Information Theory",
        "deadline": "2026-01-16", "notification": None,
        "start": "2026-06-28", "end": "2026-07-03",
        "location": "Guangzhou, China",
        "url": "https://2026.ieee-isit.org/",
    },
    {
        "name": "VTC2026-Spring",
        "full_name": "IEEE 103rd Vehicular Technology Conference",
        "organizer": "IEEE", "category": "Communications",
        "deadline": "2026-01-04", "notification": None,
        "start": "2026-06-09", "end": "2026-06-12",
        "location": "Nice, France",
        "url": "https://events.vtsociety.org/vtc2026-spring/",
    },
    {
        "name": "IEEE IV 2026",
        "full_name": "IEEE Intelligent Vehicles Symposium",
        "organizer": "IEEE", "category": "ITS",
        "deadline": "2025-11-15", "notification": None,
        "start": "2026-06-22", "end": "2026-06-25",
        "location": "Detroit, MI, USA",
        "url": "https://ieee-iv.org/2026/",
    },
    {
        "name": "OECC 2026",
        "full_name": "OptoElectronics and Communications Conference",
        "organizer": "IEICE", "category": "Optical Communications",
        "deadline": "2026-02-27", "notification": None,
        "start": "2026-06-28", "end": "2026-07-02",
        "location": "Busan, South Korea",
        "url": "https://oecc2026.org/",
    },
    {
        "name": "INFOCOM 2026",
        "full_name": "IEEE International Conference on Computer Communications",
        "organizer": "IEEE", "category": "Communications",
        "deadline": "2025-07-31", "notification": None,
        "start": "2026-05-18", "end": "2026-05-21",
        "location": "Tokyo, Japan",
        "url": "https://www.comsoc.org/conferences-events/ieee-international-conference-computer-communications-2026",
    },
    {
        "name": "ICCC 2026",
        "full_name": "IEEE/CIC International Conference on Communications in China",
        "organizer": "IEEE", "category": "Communications",
        "deadline": "2026-03-23", "notification": None,
        "start": "2026-08-07", "end": "2026-08-09",
        "location": "Wuhan, China",
        "url": "https://www.comsoc.org/conferences-events/ieeecic-international-conference-communications-china-2026",
    },
    {
        "name": "VTC2026-Fall",
        "full_name": "IEEE 104th Vehicular Technology Conference",
        "organizer": "IEEE", "category": "Communications",
        "deadline": "2026-03-21", "notification": None,
        "start": "2026-09-06", "end": "2026-09-09",
        "location": "Boston, MA, USA",
        "url": "https://events.vtsociety.org/vtc2026-fall/",
    },
    {
        "name": "ISITA 2026",
        "full_name": "International Symposium on Information Theory and Its Applications",
        "organizer": "IEICE", "category": "Information Theory",
        "deadline": "2026-04-30", "notification": None,
        "start": "2026-11-01", "end": "2026-11-04",
        "location": "Okinawa, Japan",
        "url": "https://isita.ieice.org/2026/",
    },
    {
        "name": "ACP 2026",
        "full_name": "Asia Communications and Photonics Conference",
        "organizer": "IEICE/IEEE", "category": "Optical Communications",
        "deadline": "2026-07-15", "notification": "2026-09-01",
        "start": "2026-11-01", "end": "2026-11-04",
        "location": "Hangzhou, China",
        "url": "https://www.acpconf.com/",
    },
    {
        "name": "ITW 2026",
        "full_name": "IEEE Information Theory Workshop",
        "organizer": "IEEE", "category": "Information Theory",
        "deadline": "2026-05-03", "notification": None,
        "start": "2026-11-10", "end": "2026-11-13",
        "location": "Tempe, AZ, USA",
        "url": "https://2026.ieee-itw.org/",
    },
    {
        "name": "APCC 2026",
        "full_name": "Asia-Pacific Conference on Communications",
        "organizer": "IEICE/IEEE", "category": "Communications",
        "deadline": "2026-09-20", "notification": None,
        "start": "2026-11-10", "end": "2026-11-12",
        "location": "Xi'an, China",
        "url": "https://www.apcc2026.org/index.html",
    },
    {
        "name": "GLOBECOM 2026",
        "full_name": "IEEE Global Communications Conference",
        "organizer": "IEEE", "category": "Communications",
        "deadline": "2026-05-03", "notification": None,
        "start": "2026-12-07", "end": "2026-12-11",
        "location": "Macau, China",
        "url": "https://globecom2026.ieee-globecom.org/",
    },
    # ── 2027 ─────────────────────────────────────────────────────────────────
    {
        "name": "ITW 2027",
        "full_name": "IEEE Information Theory Workshop",
        "organizer": "IEEE", "category": "Information Theory",
        "deadline": "2026-10-11", "notification": "2026-12-15",
        "deadline_note": "Extended · 23:59 AoE",
        "start": "2027-04-05", "end": "2027-04-08",
        "location": "Munich, Germany",
        "url": "https://2027.ieee-itw.org/index.php/call-papers",
    },
    {
        "name": "WCNC 2027",
        "full_name": "IEEE Wireless Communications and Networking Conference",
        "organizer": "IEEE", "category": "Communications",
        "deadline": "2026-10-19", "notification": None,
        "deadline_note": "Extended",
        "deadline_url": "https://www.linkedin.com/posts/ieee-communications-society_this-is-your-last-chance-the-deadline-has-activity-7513195142284099584-NHJp",
        "start": "2027-04-05", "end": "2027-04-08",
        "location": "Panama City, Panama",
        "url": "https://www.comsoc.org/conferences-events/ieee-wireless-communications-and-networking-conference-2027",
    },
    {
        "name": "INFOCOM 2027",
        "full_name": "IEEE International Conference on Computer Communications",
        "organizer": "IEEE", "category": "Communications",
        "deadline": "2026-07-31", "notification": None,
        "start": "2027-05-24", "end": "2027-05-27",
        "location": "Honolulu, HI, USA",
        "url": "https://www.comsoc.org/conferences-events/ieee-international-conference-computer-communications-2027",
    },
    {
        "name": "ICC 2027",
        "full_name": "IEEE International Conference on Communications",
        "organizer": "IEEE", "category": "Communications",
        "deadline": "2026-10-02", "notification": "2027-01-15",
        "deadline_note": "Original deadline",
        "start": "2027-05-30", "end": "2027-06-03",
        "location": "Washington, DC, USA",
        "url": "https://www.comsoc.org/conferences-events/ieee-international-conference-communications-2027",
    },
    {
        "name": "IEEE IV 2027",
        "full_name": "IEEE Intelligent Vehicles Symposium",
        "organizer": "IEEE", "category": "ITS",
        "deadline": "2026-11-15", "notification": "2027-01-15",
        "start": "2027-06-15", "end": "2027-06-18",
        "location": "Perth, Australia",
        "url": "https://ieee-itss-korea.github.io/web/en/events/2027-06-iv-2027/",
    },
    {
        "name": "VTC2027-Spring",
        "full_name": "IEEE 105th Vehicular Technology Conference",
        "organizer": "IEEE", "category": "Communications",
        "deadline": "2026-10-14", "notification": "2026-12-20",
        "deadline_note": "Final extension",
        "start": "2027-06-20", "end": "2027-06-23",
        "location": "Hamburg, Germany",
        "url": "https://events.vtsociety.org/vtc2027-spring/",
        "deadline_url": "https://events.vtsociety.org/vtc2027-spring/call-for-papers-2/",
        "tracks": [
            {
                "label": "Workshop papers",
                # Notification: https://events.vtsociety.org/vtc2027-spring/workshops/
                "deadline": "2027-01-08", "notification": "2027-03-01",
                "deadline_note": "Extended",
                "deadline_url": "https://events.vtsociety.org/vtc2027-spring/current-workshops/",
            },
            {
                "label": "Recent Results",
                "deadline": "2027-02-01", "notification": "2027-03-15",
                "deadline_note": "Full paper",
                "deadline_url": "https://events.vtsociety.org/vtc2027-spring/recent-results/",
            },
        ],
    },
    {
        "name": "ISIT 2027",
        "full_name": "IEEE International Symposium on Information Theory",
        "organizer": "IEEE", "category": "Information Theory",
        "deadline": "2027-01-15", "notification": "2027-03-27",
        "deadline_note": "Extended · 23:59 AoE",
        "start": "2027-06-27", "end": "2027-07-02",
        "location": "Sorrento, Italy",
        "url": "https://2027.ieee-isit.org/",
        "deadline_url": "https://2027.ieee-isit.org/call-papers",
        "tracks": [
            {
                "label": "Recent Results abstracts",
                "deadline": "2027-04-04", "notification": "2027-04-12",
                "deadline_note": "One page · 23:59 AoE · No proceedings",
                "deadline_url": "https://2027.ieee-isit.org/call-recent-results",
            },
        ],
    },
    {
        "name": "OECC & IP 2027",
        "full_name": "OptoElectronics and Communications Conference & Information Photonics",
        "organizer": None, "category": "Optical Communications",
        "deadline": "2027-02-21", "notification": "2027-04-30",
        "start": "2027-07-04", "end": "2027-07-08",
        "location": "Taichung, Taiwan",
        "url": "https://oeccip2027.org/",
        "deadline_url": "https://oeccip2027.org/pages/38",
        "tracks": [
            {
                "label": "Post-deadline papers",
                "deadline": "2027-06-16", "notification": "2027-06-30",
                "deadline_url": "https://oeccip2027.org/pages/38",
            },
        ],
    },
    {
        "name": "VTC2027-Fall",
        "full_name": "IEEE 106th Vehicular Technology Conference",
        "organizer": "IEEE", "category": "Communications",
        "deadline": "2027-02-01", "notification": "2027-04-14",
        "start": "2027-09-27", "end": "2027-09-30",
        "location": "Osaka, Japan",
        "url": "https://events.vtsociety.org/vtc2027-fall/",
        "deadline_url": "https://events.vtsociety.org/vtc2027-fall/call-for-papers/",
    },
    {
        "name": "GLOBECOM 2027",
        "full_name": "IEEE Global Communications Conference",
        "organizer": "IEEE", "category": "Communications",
        "deadline": None, "notification": None,
        "start": "2027-12-12", "end": "2027-12-16",
        "location": "Sydney, Australia",
        "url": "https://www.comsoc.org/conferences-events/ieee-global-communications-conference-2027",
    },
    # ── 2028 ─────────────────────────────────────────────────────────────────
    {
        "name": "ISIT 2028",
        "full_name": "IEEE International Symposium on Information Theory",
        "organizer": "IEEE", "category": "Information Theory",
        "deadline": "2028-01-15", "notification": "2028-04-15",
        "deadline_note": "Preliminary schedule",
        "start": "2028-06-25", "end": "2028-06-30",
        "location": "Seoul, South Korea",
        "url": "https://isit2028.github.io/",
    },
    {
        "name": "IEEE IV 2028",
        "full_name": "IEEE Intelligent Vehicles Symposium",
        "organizer": "IEEE", "category": "ITS",
        "deadline": None, "notification": None,
        "start": "2028-06-27", "end": "2028-06-30",
        "location": "Barcelona, Spain",
        "url": "https://ieee-itss.org/conf/iv/",
    },
]


def validate(conferences: list[dict]) -> None:
    names = set()
    for event in conferences:
        name = event["name"]
        if not name or name in names:
            raise ValueError(f"Missing or duplicate conference: {name!r}")
        names.add(name)
        tracks = event.get("tracks", [])
        if len({track["label"] for track in tracks}) != len(tracks):
            raise ValueError(f"{name}: duplicate track")
        for call in [event, *tracks]:
            dates = [call["deadline"], call["notification"], event["start"], event["end"]]
            known = [value for value in dates if value is not None]
            if any(date.fromisoformat(value).isoformat() != value for value in known):
                raise ValueError(f"{name}: expected YYYY-MM-DD")
            if known != sorted(known):
                raise ValueError(f"{name}: dates out of order: {known}")
            for link in (event["url"], call.get("deadline_url", event["url"])):
                url = urlsplit(link)
                if url.scheme != "https" or not url.hostname:
                    raise ValueError(f"{name}: invalid URL {link}")


def main() -> None:
    validate(CONFERENCES)
    previous = json.loads(OUTPUT_FILE.read_text(encoding="utf-8")) if OUTPUT_FILE.exists() else {}
    # The browser sorts by the visitor's current date. A rerun alone is not an update.
    if previous.get("conferences") == CONFERENCES:
        updated = date.fromisoformat(previous["updated"])
    else:
        updated = datetime.now(timezone.utc).date()
    output = {"updated": updated.isoformat(), "conferences": CONFERENCES}
    OUTPUT_FILE.parent.mkdir(exist_ok=True)
    OUTPUT_FILE.write_text(json.dumps(output, ensure_ascii=False, indent=2) + "\n",
                           encoding="utf-8", newline="\n")
    print(f"{len(CONFERENCES)} conferences. Data last changed on {updated}.")


if __name__ == "__main__":
    main()
