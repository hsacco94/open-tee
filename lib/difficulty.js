// Difficulty from USGA slope rating.
//
// Slope runs 55–155; 113 is a course of "standard" difficulty for a bogey
// golfer. Course rating (what a scratch golfer shoots) is shown alongside
// but the bucket comes from slope, since slope is what makes a course play
// hard for the average player.

export const DIFFICULTY_LEVELS = ['easy', 'moderate', 'challenging', 'hard'];

export function difficultyFor(course) {
  const slope = course.slope;
  if (slope == null) {
    return { level: 'unrated', label: 'Unrated', score: null, slope: null, rating: course.course_rating ?? null };
  }
  let level;
  if (slope < 115) level = 'easy';
  else if (slope < 123) level = 'moderate';
  else if (slope < 131) level = 'challenging';
  else level = 'hard';
  return {
    level,
    label: level[0].toUpperCase() + level.slice(1),
    score: slope,
    slope,
    rating: course.course_rating ?? null,
  };
}
