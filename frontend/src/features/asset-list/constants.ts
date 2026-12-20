// The height of every row of the list and of its placeholders, in px: the
// virtualiser counts in px, and a fixed height leaves nothing to measure.
// With a default font size well above 16 px, a row's text may no longer fit;
// page zoom scales px too, so it keeps the row as it is.
export const ROW_HEIGHT = 56;
