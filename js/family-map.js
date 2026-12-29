(function (root, factory) {
  const api = factory(root.PinSchedule);
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.FamilyMap = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (PinSchedule) {
  'use strict';

  const DEFAULT_WINDOW_DAYS = 30;

  function isFamilyMeeting(m) {
    if (!m) return false;
    const n=String(m.name||m.displayMeetingName||m.meeting_name||'');
    return [true,1,'1'].includes(m.family) || Number(m.family_meeting)===1 || ['家族','家族会'].includes(String(m.meeting_type||m.type||'')) ||
      String(m.category||m.categoryRaw||'')==='家族' || /家族|白菊/.test(n+' '+String(m.group_name||''));
  }
  function familyAudience(m) {
    if (!isFamilyMeeting(m)) return '';
    if (m.family_audience || m.familyAudience) return m.family_audience || m.familyAudience;
    const n=String(m.name||m.displayMeetingName||m.meeting_name||'').normalize('NFKC');
    if (/記念大会|研修|講演|フォーラム|セミナー|学習|イベント/.test(n)) return 'family_event';
    if (/家族(?:のみ|だけ)/.test(n)) return 'family_only';
    if (/本人.*家族|家族.*本人|(?:定例会|小例会|例会)\s*[/・･、＆&]\s*家族|合同例会/.test(n)) return 'joint';
    return 'family';
  }
  function categoryOf(m) {
    if (isFamilyMeeting(m)) return '家族';
    const explicit=String(m.categoryRaw||m.category||'');
    if (['女性','相談会','本人向け'].includes(explicit)) return explicit;
    const n=String(m.displayMeetingName||m.name||m.meeting_name||'').normalize('NFKC');
    if (/女性|婦人|アメシスト|ぴぁトーク|オリーブの会/.test(n)||/^ひまわりの会(?:\(女性のみ\))?$/.test(n)) return '女性';
    if (n.includes('相談')) return '相談会';
    return '本人向け';
  }
  function familyLabel(m) {
    return ({family:'家族対象',joint:'本人・家族',family_only:'家族のみ',family_event:'家族向け行事'})[familyAudience(m)] || '';
  }
  function displayName(m) { return String(m.display_name||m.displayName||m.name||''); }


  function addDays(date, days) {
    const result = new Date(`${date}T00:00:00Z`);
    result.setUTCDate(result.getUTCDate() + days);
    return result.toISOString().slice(0, 10);
  }

  function meetingsWithinWindow(venue, now = new Date(), windowDays = DEFAULT_WINDOW_DAYS) {
    const schedule = PinSchedule || (typeof globalThis !== 'undefined' && globalThis.PinSchedule);
    if (!schedule) return [];

    const today = schedule.jstNow(now).date;
    const lastDate = addDays(today, windowDays);
    return schedule.deduplicateMeetings(venue && venue.meetings)
      .filter(isFamilyMeeting)
      .filter(meeting => schedule.meetingOccurrences(meeting).some(item =>
        !item.cancelled &&
        !schedule.isFinished(item.date, item.end_time, now) &&
        item.date >= today &&
        item.date <= lastDate
      ));
  }

  function withEffectiveOccurrence(venue, now = new Date(), windowDays = DEFAULT_WINDOW_DAYS) {
    const schedule = PinSchedule || (typeof globalThis !== 'undefined' && globalThis.PinSchedule);
    if (!schedule) return null;

    const familyMeetings = meetingsWithinWindow(venue, now, windowDays);
    const today = schedule.jstNow(now).date;
    const lastDate = addDays(today, windowDays);
    const candidates = familyMeetings
      .flatMap(meeting => schedule.meetingOccurrences(meeting))
      .filter(item => !item.cancelled && !schedule.isFinished(item.date, item.end_time, now))
      .filter(item => item.date >= today && item.date <= lastDate)
      .sort((a, b) =>
        a.date.localeCompare(b.date) ||
        (a.start_time || '00:00').localeCompare(b.start_time || '00:00')
      );

    const occurrence = candidates[0];
    if (!occurrence) return null;
    const effectiveMeeting = {
      ...occurrence.meeting,
      next_date: occurrence.date,
      next_date_2: '',
      has_exception: occurrence.date === occurrence.meeting.next_date
        ? occurrence.meeting.has_exception : false,
      exc_type: occurrence.date === occurrence.meeting.next_date
        ? occurrence.meeting.exc_type : '',
      exc_note: occurrence.date === occurrence.meeting.next_date
        ? occurrence.meeting.exc_note : ''
    };

    return {
      ...venue,
      meetings: [
        effectiveMeeting,
        ...familyMeetings.filter(meeting => meeting !== occurrence.meeting)
      ],
      next_date: occurrence.date,
      start_time: occurrence.start_time,
      end_time: occurrence.end_time,
      effective_meeting: occurrence.meeting,
      family_meeting_count: familyMeetings.length,
      family_map: true
    };
  }

  return {
    DEFAULT_WINDOW_DAYS,
    isFamilyMeeting, categoryOf, familyAudience, familyLabel, displayName,
    meetingsWithinWindow,
    withEffectiveOccurrence
  };
});
