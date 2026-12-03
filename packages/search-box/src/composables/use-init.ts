import { showDropdown, showPopover } from '../utils/dropdown.ts'
import { hasTagItem } from '../utils/tag.ts'

export function useInit({ props, state, emit }) {
  const initItems = () => {
    state.groupItems = {}
    state.recordItems.forEach((item) => {
      const { groupKey = '0' } = item
      // 初始化时预置所有选项的 isFilter，确保属性在进入响应式 state 前已存在（Vue2 动态新增属性不响应）
      item.options?.forEach((subItem) => {
        subItem.isFilter = false
      })
      if (state.groupItems[groupKey]) {
        state.groupItems[groupKey].push({ ...item })
      } else {
        state.groupItems[groupKey] = [{ ...item }]
        state.matchItems[groupKey] = { attr: [], attrValue: [] }
      }
      if (state.prevItem && item.field === state.prevItem.field && item !== state.prevItem) {
        const { options, type } = item
        state.prevItem = item
        if (options?.length) {
          state.backupList = options
        }
        if (type === 'checkbox') {
          state.filterList = state.backupList
          state.checkboxGroup = []
          state.backupList?.forEach((subItem) => {
            const { label } = subItem
            if (hasTagItem(state, label)) {
              state.checkboxGroup.push(`${item.label}${label}`)
            }
            subItem.isFilter = false
          })
        }
        showDropdown(state, item.field === state.prevItem.field && item !== state.prevItem)
      }
    })
  }

  const handleClick = (e) => {
    const { backupPrevItem, prevItem } = state
    e.stopPropagation()
    // 点击前面板的显隐状态（showDropdown 打开是异步置 true）：仅面板从关闭到重新打开时才补发事件，
    // 避免面板已展开时反复点击输入框导致重复触发
    const willOpen = !state.visible
    if (props.editable) {
      state.popoverVisible = false
      state.currentEditValue = []
      if (state.propItem.label && backupPrevItem && backupPrevItem !== prevItem) {
        state.prevItem = backupPrevItem
      }
    }

    if (
      (state.hasBackupList && (state.backupList?.length === 0 || !state.backupList) && !state.inputValue) ||
      props.items.length === 0
    ) {
      showDropdown(state, false)
    } else {
      showDropdown(state)
    }

    // 只选了类别还未生成 tag 时，点击输入框重新展开该类别面板：补发 first-level-select
    // 把当前激活的类别 field 带给业务，使“仅选类别”场景也能拿到类别并更新选项
    if (willOpen && state.propItem.label && state.prevItem?.field !== undefined) {
      emit('first-level-select', state.prevItem.field)
    }
  }

  const watchOutsideClick = () => {
    if (props.editable) {
      showPopover(state, false)
    }

    state.isMouseDown = false
    showDropdown(state, false)
  }

  const watchMouseDown = () => {
    state.isMouseDown = true
  }

  const watchMouseMove = () => {
    if (state.isMouseDown) {
      state.isMouseDown = false
    }
  }

  return {
    initItems,
    watchOutsideClick,
    watchMouseDown,
    watchMouseMove,
    handleClick
  }
}
