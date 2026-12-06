import 'fake-indexeddb/auto'
import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { afterEach } from 'vitest'

// Les serveurs de GitHub sont plus lents qu'un poste : 1 s d'attente par défaut (findBy…, waitFor) ne suffit
// pas toujours (ex. écran de verrouillage après synchro, 1,06 s le 06/12/2026). 5 s laissent de la marge.
configure({ asyncUtilTimeout: 5000 })

afterEach(() => cleanup())
