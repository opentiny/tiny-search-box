// 导入工具函数和类型
import { format } from './utils/date.ts'
import { useTag } from './composables/use-tag.ts'
import { useDropdown } from './composables/use-dropdown.ts'
import { useMatch } from './composables/use-match.ts'
import { useCheckbox } from './composables/use-checkbox.ts'
import { useDatePicker } from './composables/use-datepicker.ts'
import { useNumRange } from './composables/use-num-range.ts'
import { useEdit } from './composables/use-edit.ts'
import { useCustom } from './composables/use-custom.ts'
import { useInit } from './composables/use-init.ts'
// 类型导入 - 兼容 Vue 2 和 Vue 3
import { showDropdown, showPopover } from './utils/dropdown.ts'

import { deepClone } from './utils/index.ts'
import { resetInput } from './utils/tag.ts'
import { runFieldValidation } from './utils/validate.ts'
import i18n, { t, getCurrentLocale } from './utils/i18n.ts'
export const api = [
  't',
  'state',
  'isShowClose',
  'showHelp',
  'maxlength',
  'panelMaxHeight',
  'editable',
  'emptyPlaceholder',
  'isTagDisabled',
  'deleteTag',
  'editTag',
  'backspaceDeleteTag',
  'createTag',
  'clearTag',
  'helpClick',
  'handleInput',
  'handleClick',
  'handleEvents',
  'pickerOptions',
  'resetInput',
  'selectPropChange',
  'confirmEditTag',
  'checkFormValidation',
  'handleConfirm',
  'handleEditConfirm',
  'showDropdown',
  'showPopover'
]

const resolveEmptyPlaceholder = (props, t) => props.emptyPlaceholder || t('tvp.tvpSearchbox.addPlaceholder')

const initState = ({ reactive, computed, api, i18n, watch, props, emit, vm }) => {
  const state = reactive({
    innerModelValue: [...props.modelValue],
    placeholder: props.modelValue.length > 0 ? t('tvp.tvpSearchbox.addPlaceholder') : resolveEmptyPlaceholder(props, t),
    emitter: emit,
    recordItems: [],
    groupItems: {},
    inputValue: '',
    matchItems: {},
    propItem: {},
    backupList: [],
    filterList: [],
    checkboxGroup: [],
    prevItem: {},
    backupPrevItem: null,
    formRules: null,
    validType: 'text',
    numberShowMessage: true,
    startDate: null,
    startDateTime: null,
    endDate: null,
    endDateTime: null,
    isShowTagKey: true,
    potentialOptions: null,
    dateRangeFormat: 'yyyy/MM/dd',
    datetimeRangeFormat: 'yyyy/MM/dd HH:mm:ss',
    indexMap: new Map(),
    valueMap: new Map(),
    popoverVisible: false,
    selectValue: '',
    allTypeAttri: { label: t('tvp.tvpSearchbox.rulekeyword1'), field: 'tvpKeyword', type: 'radio' },
    operatorValue: ':',
    inputEditValue: '',
    currentOperators: null,
    currentEditValue: [],
    currentModelValueIndex: -1,
    curMinNumVar: '',
    curMaxNumVar: '',
    instance: null,
    isMouseDown: false,
    currentEditSelectTags: [],
    visible: false,
    visibleTimer: null,
    hasFormError: false, // 表单校验错误状态
    formErrors: {}, // 各字段校验错误信息，模板据此显示错误提示
    mapEditKey: '', // map 类型编辑态：选中的 key
    mapEditValue: '', // map 类型编辑态：选中的 value
    mapEditValueOptions: computed(() => {
      if (!state.prevItem?.options || !state.mapEditKey) return []
      const keyItem = state.prevItem.options.find((o) => o.label === state.mapEditKey)
      return keyItem?.options || []
    }),
    hasBackupList: computed(() => {
      if (!state.propItem.label) return false
      const { type, options, asyncLoading } = state.prevItem
      // input 类型需要 options 才算有 backupList，避免无 options 时卡在 loading
      if (type === 'input') return !!options?.length
      if ([undefined, null, '', 'radio', 'checkbox', 'map'].includes(type)) {
        // 异步加载场景：声明 asyncLoading 时空数组也期望有列表，显示 loading 等待数据
        if (asyncLoading) return true
        // 非异步场景：options 为空则无 backupList，避免卡在 loading
        return !!options?.length
      }
      return false
    }),
    isIndeterminate: computed(() => state.checkboxGroup.length > 0 && state.checkboxGroup.length !== state.filterList.length),
    checkAll: computed({
      get: () => state.checkboxGroup.length && state.checkboxGroup.length === state.filterList.length,
      set: (val) => {
        if (val) {
          state.checkboxGroup = state.filterList.flatMap((item) => `${state.prevItem.label}${item.label}`)
        } else {
          state.checkboxGroup = []
        }
      }
    })
  })
  return state
}

export const renderless = (
  props,
  { getCurrentInstance, onMounted, onBeforeUnmount, computed, reactive, watch },
  { emit: $emit, nextTick, refs, vm, slots }
) => {
  const api = {} as any
  const emit = props.emitter ? props.emitter.emit : $emit
  const state = initState({ reactive, computed, api, i18n, watch, props, emit, vm })
  initAllApi({ api, state, t, props, emit, nextTick, vm, computed })
  initWatch({ watch, state, props, api, nextTick, vm })

  state.instance = vm
  // 在 Vue2 中，slots 可能通过 context 传递，需要设置到 instance 上
  if (vm && slots) {
    vm.slots = slots
  }

  // 生命周期
  onMounted(() => {
    if (typeof document !== 'undefined') {
      document.addEventListener('click', api.watchOutsideClick)
      document.addEventListener('mousedown', api.watchMouseDown)
      document.addEventListener('mousemove', api.watchMouseMove)
    }
  })

  onBeforeUnmount(() => {
    if (typeof document !== 'undefined') {
      document.removeEventListener('click', api.watchOutsideClick)
      document.removeEventListener('mousedown', api.watchMouseDown)
      document.removeEventListener('mousemove', api.watchMouseMove)
      // 清理语言检查定时器
      if (state.localeCheckInterval) {
        clearInterval(state.localeCheckInterval)
        state.localeCheckInterval = null
      }
    }
  })

  // 暴露给模板的方法
  return api
}


const initAllApi = ({ api, state, t, props, emit, nextTick, vm, computed }) => {

  // 判断某个标签是否禁止删除：依据其来源 item 的 disableDelete 配置
  const isTagDisabled = (tag) => {
    if (!tag) return false
    const item = state.recordItems.find((it) => it.field === tag.field || it.label === tag.label)
    return !!item?.disableDelete
  }

  const { deleteTag, clearTag, backspaceDeleteTag } = useTag({ props, state, emit, nextTick, isTagDisabled })
  const { editTag, confirmEditTag, selectPropChange, checkFormValidation } = useEdit({ props, state, t, nextTick, format, emit, vm })
  const { handleInput, selectFirstMap, cancelHandleInput } = useMatch({ props, state, emit, nextTick })
  const { selectPropItem, selectRadioItem, selectInputValue, createTag, helpClick, setOperator } = useDropdown({ props, emit, state, t, format, nextTick, vm, cancelHandleInput, selectFirstMap })
  const { selectCheckbox } = useCheckbox({ props, state, emit, nextTick })
  const { onConfirmDate, handleDateShow, pickerOptions } = useDatePicker({ props, state, emit, nextTick, vm })
  const { sizeChange, initFormRule } = useNumRange({ props, state, t, emit, nextTick, vm })
  const { handleConfirm, handleEditConfirm } = useCustom({ state, emit, nextTick })
  const { initItems, watchOutsideClick, watchMouseDown, watchMouseMove, handleClick } = useInit({ props, state, emit })

  const isShowClose = computed(() => props.modelValue.length || state.propItem.label || state.inputValue)

  // 日期范围任一字段变化时，重新校验开始和结束两个字段，实现联动标红
  const validateDateRange = (isDateTimeType) => {
    const verifyProps = isDateTimeType ? ['startDateTime', 'endDateTime'] : ['startDate', 'endDate']
    nextTick(() => {
      runFieldValidation(state, verifyProps)
    })
  }

  const eventsMap = () => ({
    selectInputValue,
    selectPropItem,
    selectRadioItem,
    setOperator,
    selectCheckbox,
    sizeChange,
    onConfirmDate,
    selectFirstMap,
    handleDateShow,
    validateDateRange
  })

  const setPlaceholder = (placeholderValue: string) => {
    state.placeholder = placeholderValue
  }

  const getEmptyPlaceholderValue = () => resolveEmptyPlaceholder(props, t)

  // 默认显示占位符，emptyPlaceholder 优先
  if (props.modelValue.length > 0) {
    setPlaceholder(t('tvp.tvpSearchbox.addPlaceholder'))
  } else {
    setPlaceholder(getEmptyPlaceholderValue())
  }


  const handleEvents = (eventName, p1, p2) => {
    const map = eventsMap()
    if (typeof map[eventName] === 'function') {
      map[eventName](p1, p2)
    } else {
      console.warn(`[TinySearchBox] Unknown event: ${eventName}`)
    }
  }

  // 解构所有事件方法

  Object.assign(api, {
    t,
    state,
    isShowClose,
    isTagDisabled,
    deleteTag,
    editTag,
    backspaceDeleteTag,
    createTag,
    clearTag,
    helpClick,
    handleInput,
    handleClick,
    handleEvents,
    pickerOptions,
    resetInput,
    selectPropChange,
    confirmEditTag,
    handleConfirm,
    handleEditConfirm,
    showDropdown,
    showPopover,
    checkFormValidation,
    setPlaceholder,
    initItems,
    initFormRule,
    watchOutsideClick,
    watchMouseDown,
    watchMouseMove,
  })
}

const initWatch = ({ watch, state, props, api, nextTick, vm }) => {
  // 更新 placeholder 的函数
  const updatePlaceholder = () => {
    if (state.propItem.label) {
      const { placeholder, type } = state.prevItem
      if (placeholder) {
        api.setPlaceholder(placeholder)
      } else if (type === 'map') {
        api.setPlaceholder(t('tvp.tvpSearchbox.tagPlaceholder'))
      } else if (state.backupList?.length) {
        api.setPlaceholder(t('tvp.tvpSearchbox.dynamicPlaceholder', { newValue: state.propItem.label }))
      } else {
        api.setPlaceholder(t('tvp.tvpSearchbox.addPlaceholder'))
      }
    } else {
      // 默认显示 emptyPlaceholder（如果提供）或 addPlaceholder
      const defaultPlaceholder =
        props.modelValue.length > 0 ? t('tvp.tvpSearchbox.addPlaceholder') : resolveEmptyPlaceholder(props, t)
      api.setPlaceholder(defaultPlaceholder)
    }
  }

  // 获取当前语言（优先从组件实例获取）
  const getI18nLocale = () => {
    // Vue2: 从组件实例获取
    if (vm?.$i18n?.locale) {
      return vm.$i18n.locale
    }
    // Vue3: 从组件实例获取
    if (vm?.proxy?.$i18n?.locale) {
      return vm.proxy.$i18n.locale
    }
    // 回退到默认方法
    return getCurrentLocale()
  }

  // 监听语言变化，重新设置 placeholder
  let lastLocale = getI18nLocale()
  let watchEstablished = false

  // Vue2 环境下，使用 vm.$watch 监听 i18n.locale
  if (vm?.$i18n) {
    try {
      vm.$watch(
        () => vm.$i18n.locale,
        (newLocale) => {
          if (newLocale !== lastLocale) {
            lastLocale = newLocale
            updatePlaceholder()
          }
        },
        { immediate: false }
      )
      watchEstablished = true
    } catch (e) {
      console.warn('[TinySearchBox] Unable to watch i18n.locale via vm.$watch:', e)
    }
  }

  // Vue3 环境下，使用 watch 监听
  if (vm?.proxy?.$i18n) {
    try {
      watch(
        () => vm.proxy.$i18n.locale,
        (newLocale) => {
          if (newLocale !== lastLocale) {
            lastLocale = newLocale
            updatePlaceholder()
          }
        },
        { immediate: false }
      )
      watchEstablished = true
    } catch (e) {
      console.warn('[TinySearchBox] Unable to watch i18n.locale via watch:', e)
    }
  }

  // 备用方案：仅在 watch 机制不可用时通过轮询检查语言变化
  const checkLocaleChange = () => {
    const currentLocale = getI18nLocale()
    if (currentLocale !== lastLocale) {
      lastLocale = currentLocale
      updatePlaceholder()
    }
  }

  if (typeof window !== 'undefined' && !watchEstablished) {
    state.localeCheckInterval = setInterval(checkLocaleChange, 1000)
  }

  // 监听 props.modelValue 变化时也检查语言
  watch(
    () => props.modelValue,
    () => {
      checkLocaleChange()
    }
  )

  // editable 运行时变化时重建表单校验规则（initFormRule 按 editable 整体重建，重复调用幂等）
  watch(
    () => props.editable,
    () => {
      api.initFormRule()
    }
  )

  // maxlength 运行时变化时重建表单校验规则（validator 在 initFormRule 时读取 maxlength，重复调用幂等）
  watch(
    () => props.maxlength,
    () => {
      api.initFormRule()
    }
  )

  // 监听器
  watch(
    () => props.items,
    (newVal) => {
      const wasOpen = state.visible
      const currentField = state.prevItem && state.prevItem.field

      state.recordItems = deepClone(newVal)
      api.initItems()
      api.initFormRule()
      nextTick(() => {
        api.initItems()
        api.initFormRule()

        // 如果二级面板已打开，则保持不关闭并刷新当前字段的选项
        if (wasOpen && state.propItem.label) {
          const updated = state.recordItems.find((it) => it.field === currentField) || state.prevItem
          state.prevItem = updated || {}
          state.backupList = updated && updated.options ? [...updated.options] : []
          // 预置 isFilter，避免 Vue2 下动态新增属性不被侦测导致过滤不响应
          state.backupList?.forEach((item) => {
            item.isFilter = false
          })
          state.filterList = state.backupList ? [...state.backupList] : []
          showDropdown(state) // 保持展开
        }
      })
    },
    {
      deep: true,
      immediate: true
    }
  )

  watch(
    () => state.popoverVisible,
    (newVal) => {
      if (!newVal && !state.inputEditValue.length) {
        if (state.prevItem && state.prevItem.mergeTag) {
          state.inputEditValue = Array.isArray(state.currentEditSelectTags)
            ? state.currentEditSelectTags
            : []
        } else {
          state.inputEditValue = Array.isArray(state.currentEditSelectTags)
            ? state.currentEditSelectTags.join(',')
            : (state.currentEditSelectTags || '')
        }
      }
      // 关闭编辑面板时重置校验错误状态
      if (!newVal) {
        state.hasFormError = false
      }
    },
    {
      immediate: true
    }
  )

  // 监听编辑面板相关字段变化，检查校验状态
  watch(
    () => {
      // 获取需要监听的字段值
      const fields = {
        inputEditValue: state.inputEditValue,
        startDate: state.startDate,
        endDate: state.endDate,
        startDateTime: state.startDateTime,
        endDateTime: state.endDateTime
      }
      // 如果是 numRange 类型，添加动态字段
      if (state.curMinNumVar && state.curMaxNumVar) {
        fields[state.curMinNumVar] = state[state.curMinNumVar]
        fields[state.curMaxNumVar] = state[state.curMaxNumVar]
      }
      return fields
    },
    () => {
      if (state.popoverVisible) {
        nextTick(() => {
          api.checkFormValidation()
        })
      }
    },
    { deep: true }
  )

  watch(
    () => state.propItem.label,
    (newValue) => {
      // 使用统一的更新函数
      updatePlaceholder()
    }
  )

  watch(
    () => props.modelValue,
    (newVal) => {
      if (newVal) {
        state.indexMap.clear()
        state.valueMap.clear()
        newVal.forEach((item, index) => {
          const value = `${item.label}${item.value}`
          state.indexMap.set(item.label, index)
          state.valueMap.set(value, index)
          if (item.options?.length > 0) {
            item.options.forEach((option) => {
              const optionValue = `${item.label}${option.label}`
              state.valueMap.set(optionValue, index)
            })
          }
        })
        showPopover(state, false)
        if (newVal.length === 0) {
          api.setPlaceholder(resolveEmptyPlaceholder(props, t))
        }

        if (props.editable && !state.inputEditValue.length && newVal[0]) {
          const tag = newVal[0]
          const prev = state.recordItems.find((it) => it.field === tag.field) || tag
          if (prev.mergeTag && tag.options) {
            const labels = tag.options.flatMap((o) => o.label) || []
            state.inputEditValue = labels
            state.currentEditSelectTags = labels
          } else {
            const v = tag.value
            state.inputEditValue = Array.isArray(v) ? v.join(',') : (v || '')
          }
        }
        state.innerModelValue = [...newVal]
      }
    },
    {
      deep: true,
      immediate: true
    }
  )
}