import { describe, expect, it } from 'vitest'
import { createEventBus, createExportsFake, createKvpFake, type EventBus } from '@openmemorykit/core/testing'
import { createSerializationFake, EmptyTableShape } from '@openmemorykit/core/testing'

describe('@openmemorykit/core/testing', () => {
  it('exports the event bus with its type', () => {
    const bus: EventBus = createEventBus(createSerializationFake(EmptyTableShape.List))
    expect(bus.pendingNetwork()).toBe(0)
  })

  it('exports the exports fake and the KVP fake', () => {
    expect(typeof createExportsFake).toBe('function')
    expect(typeof createKvpFake).toBe('function')
  })
})
