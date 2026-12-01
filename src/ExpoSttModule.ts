import { requireNativeModule } from 'expo';

import type { ExpoSttNativeModule } from './ExpoSttModule.types';

export default requireNativeModule<ExpoSttNativeModule>('ExpoStt');
