// The colors to choose from. Values are saved in documents and in the app state, so a
// color can be added here, but changing one does not change what is already saved.

export interface ColorChoice {
  /** Null for the usual color, which follows the theme and is not saved. */
  value: string | null
  name: string
}

const GREY = { value: '#aaaaaa', name: 'Grey' }
const DARK_GREY = { value: '#333333', name: 'Dark grey' }
const YELLOW = { value: '#ffec9f', name: 'Yellow' }
const PASTELS = [
  { value: '#9fedff', name: 'Light blue' },
  { value: '#ffb8d2', name: 'Pink' },
  { value: '#b5ecb0', name: 'Green' },
  { value: '#d3c1ff', name: 'Purple' },
  { value: '#ffcf9f', name: 'Orange' }
]

/** The first one is for new shapes. */
export const SHAPE_COLORS = [GREY, DARK_GREY, YELLOW, ...PASTELS]

/** The usual one is the bright yellow of the design. */
export const HIGHLIGHT_COLORS: ColorChoice[] = [{ value: null, name: 'Yellow' }, ...PASTELS]

/** The usual one is the dark folder of the design. */
export const FOLDER_COLORS: ColorChoice[] = [
  { value: null, name: 'Usual color' },
  GREY,
  YELLOW,
  ...PASTELS
]
