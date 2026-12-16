-- Log every physical stock change per warehouse into stock_move.
-- Covers reception, manual edits, transfers, order shipping and imports.
CREATE OR REPLACE FUNCTION public._trg_log_stock_move()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_before numeric := 0;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    v_before := COALESCE(OLD.stock_on_hand, 0);
  END IF;

  IF COALESCE(NEW.stock_on_hand, 0) <> v_before THEN
    INSERT INTO public.stock_move (warehouse_id, product_id, qty_delta, on_hand_before, on_hand_after)
    VALUES (NEW.warehouse_id, NEW.product_id, NEW.stock_on_hand - v_before, v_before, NEW.stock_on_hand);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_log_stock_move ON public.inventory_balance;
CREATE TRIGGER trg_log_stock_move
AFTER INSERT OR UPDATE ON public.inventory_balance
FOR EACH ROW EXECUTE FUNCTION public._trg_log_stock_move();

CREATE INDEX IF NOT EXISTS stock_move_created_idx ON public.stock_move (created_at DESC);
