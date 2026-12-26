import { useFolderColor } from '../lib/folderColors'
import Icon from './Icon'

/** The icon of a folder, in the color the user gave it. */
function FolderIcon({ path, width }: { path: string; width?: number }): React.JSX.Element {
  return <Icon name="folder" width={width} color={useFolderColor(path)} />
}

export default FolderIcon
