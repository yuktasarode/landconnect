import { render } from '@testing-library/react-native';
import ListedByBadge from '../components/ListedByBadge';

describe('ListedByBadge', () => {
  it('shows who listed the property', async () => {
    expect((await render(<ListedByBadge listedBy="broker" />)).getByText('🤝 Listed by Broker')).toBeTruthy();
    expect((await render(<ListedByBadge listedBy="seller" />)).getByText('🏷️ Listed by Owner')).toBeTruthy();
  });
  it('renders nothing when the lister is unknown', async () => {
    expect((await render(<ListedByBadge listedBy={null} />)).toJSON()).toBeNull();
  });
});
