import { createFivemKvpStore } from '../../src/server/kvp'
import { describeFivemKvpAdapter } from '../support/kvp-adapter-contract'

describeFivemKvpAdapter('server', createFivemKvpStore)
