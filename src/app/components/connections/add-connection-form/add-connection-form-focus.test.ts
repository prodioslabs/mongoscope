import { describe, expect, it } from 'vitest'
import { INLINE_ADD_CONNECTION_REFOCUS_KEY } from '../../../shortcuts'
import {
  formEscapeEnabled,
  formFieldNavigationEnabled,
  formRefocusEnabled,
  isEditingFocused,
} from './add-connection-form-focus'

describe('add-connection-form focus gates', () => {
  it('treats a non-null focused editor as editing (same as whenNotEditing inverted)', () => {
    expect(isEditingFocused(null)).toBe(false)
    expect(isEditingFocused({})).toBe(true)
  })

  it('enables tab/shift+tab field navigation only while focused', () => {
    expect(formFieldNavigationEnabled({ formEnabled: true, saving: false, editing: true })).toBe(
      true,
    )
    expect(formFieldNavigationEnabled({ formEnabled: true, saving: false, editing: false })).toBe(
      false,
    )
    expect(formFieldNavigationEnabled({ formEnabled: false, saving: false, editing: true })).toBe(
      false,
    )
    expect(formFieldNavigationEnabled({ formEnabled: true, saving: true, editing: true })).toBe(
      false,
    )
  })

  it('enables Esc for blur only while focused; cancel mode always when form active', () => {
    expect(
      formEscapeEnabled({
        formEnabled: true,
        saving: false,
        editing: true,
        escapeBehavior: 'blur',
      }),
    ).toBe(true)
    expect(
      formEscapeEnabled({
        formEnabled: true,
        saving: false,
        editing: false,
        escapeBehavior: 'blur',
      }),
    ).toBe(false)
    expect(
      formEscapeEnabled({
        formEnabled: true,
        saving: false,
        editing: false,
        escapeBehavior: 'cancel',
      }),
    ).toBe(true)
    expect(
      formEscapeEnabled({
        formEnabled: true,
        saving: false,
        editing: true,
        escapeBehavior: 'cancel',
      }),
    ).toBe(true)
  })

  it('enables re-focus only for inline blur mode while blurred', () => {
    expect(INLINE_ADD_CONNECTION_REFOCUS_KEY).toBe('a')
    expect(
      formRefocusEnabled({
        formEnabled: true,
        saving: false,
        editing: false,
        escapeBehavior: 'blur',
      }),
    ).toBe(true)
    expect(
      formRefocusEnabled({
        formEnabled: true,
        saving: false,
        editing: true,
        escapeBehavior: 'blur',
      }),
    ).toBe(false)
    expect(
      formRefocusEnabled({
        formEnabled: true,
        saving: false,
        editing: false,
        escapeBehavior: 'cancel',
      }),
    ).toBe(false)
  })
})
