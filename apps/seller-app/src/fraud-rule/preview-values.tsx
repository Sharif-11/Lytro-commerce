import { View } from 'react-native';
import { HubContext } from '../hub/hub-context';
import { PREVIEW_HUB } from '../hub/preview-hub';
import { color } from '../ui/theme';
import { FraudRuleBody } from './screens/fraud-rule';
import { frw } from './words';

const nothing = (): void => undefined;

/** F-16 with the sketch's values: the automatic check off (on tap), Steadfast connected, each check free. */
export function FraudRulePreview(): React.JSX.Element {
  return (
    <HubContext.Provider value={PREVIEW_HUB}>
      <View style={{ flex: 1, backgroundColor: color.surface }}>
        <FraudRuleBody
          rule={{ codOrders: false, minAmount: null }}
          loadFailure={null}
          readOnly={false}
          on={false}
          min=""
          problem={null}
          failure={null}
          busy={false}
          steadfast
          canConnect
          cost={frw('p37FrCostD')}
          onRetry={nothing}
          onToggle={nothing}
          onMin={nothing}
          onConnect={nothing}
          onSave={nothing}
        />
      </View>
    </HubContext.Provider>
  );
}
