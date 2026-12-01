import { createFivemKvpStore } from '../../src/client/kvp'
import { describeFivemKvpAdapter } from '../support/kvp-adapter-contract'

describeFivemKvpAdapter('client', createFivemKvpStore)
