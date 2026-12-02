// Whether people can start a school, or join one with a link. Off until the
// school side is finished. The app and the marketing pages (site/) both read
// it, so it's one switch for every way in. People already in a school keep
// everything, except the join link.
//
// The server has its own half, which is what really stops it: the
// SCHOOL_SIGNUPS_OPEN environment variable. How to turn both on, in which
// order: docs/school-signups.md.
export const SCHOOL_SIGNUPS_OPEN = false as boolean
