import { KeyboardSensor } from '@dnd-kit/core'
import type { KeyboardSensorOptions } from '@dnd-kit/core'
import type { KeyboardEvent } from 'react'

const LIFT_KEY = 'm'

interface ActivatorContext {
  active: { activatorNode: { current: HTMLElement | null } }
}

/**
 * Like KeyboardSensor, but lifting is the letter M (by character, so it works on any keyboard
 * layout) without Ctrl/Meta/Alt and not on auto-repeat. Enter and Space keep their button meaning.
 */
export class LiftKeyboardSensor extends KeyboardSensor {
  static override activators = [
    {
      eventName: 'onKeyDown' as const,
      handler: (event: KeyboardEvent, { onActivation }: KeyboardSensorOptions, { active }: ActivatorContext) => {
        const isPlainM = event.key.toLowerCase() === LIFT_KEY && !event.ctrlKey && !event.metaKey && !event.altKey
        if (!isPlainM || event.nativeEvent.repeat) return false
        const activator = active.activatorNode.current
        if (activator && event.target !== activator) return false
        event.preventDefault()
        onActivation?.({ event: event.nativeEvent })
        return true
      },
    },
  ]
}
