// The React side of the store: the app state and its actions, re-rendered on every change.
import { useSyncExternalStore } from 'react'
import { storageMessages, type AppStore } from '@/storage/keys'
import { getAppStore } from '@/storage/store'

/** App state plus actions. Pass a store in tests; the app uses the default one. */
export function useAppData(store: AppStore = getAppStore()) {
  const state = useSyncExternalStore(store.subscribe, store.getState)
  return {
    ...state,
    /** Latest data, for callbacks that run later (a toast action) and must not use a stale render. */
    getData: () => store.getState().data,
    /** True when the banner shows a storage problem (read-only or failed write), right after an action. */
    storageFailed: () => {
      const { readOnly, error } = store.getState()
      return readOnly || error === storageMessages.unavailable
    },
    setMe: store.setMe,
    addFestival: store.addFestival,
    updateFestival: store.updateFestival,
    deleteFestival: store.deleteFestival,
    toggleAttendance: store.toggleAttendance,
    markComing: store.markComing,
    setAttendees: store.setAttendees,
    moveFestivalDates: store.moveFestivalDates,
    addPerson: store.addPerson,
    updatePerson: store.updatePerson,
    deletePerson: store.deletePerson,
    setOutfit: store.setOutfit,
    dismissError: store.dismissError,
  }
}
