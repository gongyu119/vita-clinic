/** 与闲置随机动作同一套 ID（来自当前形象动作面板）
 *  名称按「画面左右」标注：人正对镜头时，它的右手在画面左侧。
 */

export const AVATAR_ACTIONS = [
  'A_RH_emphasize2_O',
  'A_RH_emphasize_twice_O',
  'A_RH_emphasize_twohands_O',
  'A_RH_no_O',
  'A_RH_ok_O',
  'A_RH_Show_right_O',
  'A_RH_sit_good_O',
  'A_RH_sit_hello_O',
  'A_RLH_welcome_O',
] as const

export type AvatarActionId = (typeof AVATAR_ACTIONS)[number]

export const AVATAR_ACTION_OPTIONS: { id: AvatarActionId; label: string }[] = [
  { id: 'A_RH_emphasize2_O', label: '强调 2' },
  { id: 'A_RH_emphasize_twice_O', label: '强调两次' },
  { id: 'A_RH_emphasize_twohands_O', label: '双手强调' },
  { id: 'A_RH_no_O', label: '否定' },
  { id: 'A_RH_ok_O', label: 'OK' },
  { id: 'A_RH_Show_right_O', label: '右侧示意' },
  { id: 'A_RH_sit_good_O', label: '坐姿点赞' },
  { id: 'A_RH_sit_hello_O', label: '坐姿打招呼' },
  { id: 'A_RLH_welcome_O', label: '双手欢迎' },
]
