import React, { useEffect, useState } from 'react';
import { Tabs } from './ui/PageKit';
import { BuyNumberView } from './BuyNumberView';
import { SmsNumbersView } from './SmsNumbersView';
import { api } from '../api/client';
import { User } from '../types';

interface Props {
  user: User | null;
  walletBalance: number;
  onOpenFundWallet: () => void;
  onOpenAuth: () => void;
  onOrderCompleted: () => void;
  onBalanceUpdated: (n: number) => void;
  /** which server opens first; /buy2 opens Server II */
  initial?: 'one' | 'two';
}

/**
 * The one Buy Number page. Server I is the original number provider; Server II (SMS-Cool) is added next to it.
 * Server II shows only when the admin has it switched on.
 */
export const BuyNumberHub: React.FC<Props> = ({ initial = 'one', onBalanceUpdated, ...rest }) => {
  const [server, setServer] = useState<'one' | 'two'>(initial);
  const [twoOn, setTwoOn] = useState(false);
  useEffect(() => { setServer(initial); }, [initial]);
  useEffect(() => { api.sms.get<{ numbers?: boolean }>('/enabled').then(f => setTwoOn(!!f.numbers)).catch(() => setTwoOn(false)); }, []);

  const showTwo = twoOn && server === 'two';
  return (
    <div className="space-y-5 max-w-5xl mx-auto">
      {twoOn && (
        <div className="max-w-xs">
          <Tabs value={server} onChange={setServer} items={[{ id: 'one', label: 'Server I' }, { id: 'two', label: 'Server II' }]} />
        </div>
      )}
      {showTwo
        ? <SmsNumbersView walletBalance={rest.walletBalance} onOpenFundWallet={rest.onOpenFundWallet} onBalanceUpdated={onBalanceUpdated} />
        : <BuyNumberView {...rest} />}
    </div>
  );
};
